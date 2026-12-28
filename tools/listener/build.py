"""Builds the listener: the files in site/listener that let the app hear which French sounds were said, for reading aloud.

  pip install -r tools/listener/requirements.txt
  python tools/listener/build.py          (about 5 minutes on 4 processor cores, 4 GB of memory, 620 MB of downloads)

1. It takes a French sound-recognition model and stores its numbers in 8 bits instead of 32: 96 MB instead of 378.
2. It adds a second opinion. The model has twelve layers, and the last ones know common words: they still hear a clean "bonjour"
   when somebody says "bojour". The sixth layer follows the sound itself. A small classifier, trained here on two hours of
   French speech, turns what this layer knows into sounds. The app compares both opinions.
3. It writes the model in eight parts, so that a phone can go on where a broken download stopped, and a small plan of the model,
   which says where in these parts the numbers are. With it, the listener needs 100 MB less memory. Next to them come the program
   that runs the model in a browser (ONNX Runtime Web) and a list of the files to download, with their sizes and checksums.
"""
import hashlib
import io
import json
import multiprocessing
import subprocess
import tarfile
import unicodedata
from pathlib import Path

import numpy as np
import onnx
import onnxruntime
import pyarrow.parquet
import soundfile
from onnx import TensorProto, helper, numpy_helper
from onnx.external_data_helper import set_external_data
from safetensors.numpy import load_file

HERE = Path(__file__).resolve().parent
CACHE = HERE / ".cache"
OUT = HERE.parents[1] / "site" / "listener"
HUB = "https://huggingface.co"
FILES = {
    # The original model, by Malo Olivier, Julien Hauret and Éric Bavu. MIT licence.
    "weights": (f"{HUB}/Cnam-LMSSC/wav2vec2-french-phonemizer/resolve/12cd9dbad43d19ccebfe89041a7aad2df7133230/model.safetensors",
                "ec9f73b80ea5e7755a113e6b23da03aa204316361d7d0f5be057d7a6395cdd0e"),
    # The same model as a graph of operations, by baronx16. MIT licence. Only the graph is used, not its 4-bit numbers.
    "graph": (f"{HUB}/baronx16/wav2vec2-french-phonemizer-onnx/resolve/48c89e783c248c1daf0ef41922464a12964a0b46/onnx/model_q4.onnx",
              "0597f097aeb86b8048da7767e32f082f3da1e89036df1031e042254182d4d2bc"),
    # One hour of French audiobooks: Multilingual LibriSpeech (MLS). CC BY 4.0.
    "books": (f"{HUB}/datasets/facebook/multilingual_librispeech/resolve/2e83e61823b4c47dcbcb1980bb88601274127609/french/1_hours-00000-of-00001.parquet",
              "289811be92a1f41b6d7cc92b342a7d6f6839a78f54ad6bcbaf9e10e034d8b554"),
    # Nearly an hour of French by speakers from Cameroon, Chad, Congo and Gabon: African Accented French, https://www.openslr.org/57. Apache 2.0.
    "africa": (f"{HUB}/datasets/BrunoHays/small_african_accented_french_test/resolve/45fa6abd971a4f8b58ded4511962b0b88a898266/data/test-00000-of-00001.parquet",
               "8995518f670f4a3f72fcd1106d347177c81672398de7ad654c7eabaa191c3322"),
    # ONNX Runtime Web 1.31.1, by Microsoft. MIT licence.
    "runtime": ("https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz",
                "bdccdb9fbb9ab537247c0c734e9b1d2b1b338b4f2a09faa58f0dc1cfa27c312c"),
}
PARTS = 8
RATE = 16_000  # samples per second
MARGIN = 5_600  # samples of silence that the model needs before and after a short phrase
LAYER = 6  # of 12
VOCAB = json.loads((HERE.parent / "audio" / "vocab.json").read_text(encoding="utf-8"))

# Sounds that count as the same, as in site/app/ear.js. 0 is "nothing new here".
ALIKE = {"a": "ɑɐʌ", "e": "ɛ", "o": "ɔɒ", "ø": "œəɜ", "i": "ɪɨ", "u": "ʊ", "ʁ": "rxɣɹɾ", "w": "ʍ", "v": "β", "y": "ɥ"}
NAMES = ["", *"aeoøiuyʁwjvbdfhklmnpstzçðŋɡɬɲʃʒ\u0303θ"]
NUMBER = {symbol: number for number, name in enumerate(NAMES) for symbol in (name, *ALIKE.get(name, "")) if symbol}

# What the second opinion can tell apart. The app has the same list.
EARLY = ["", *"aeoøiuy", "ɛ\u0303", "ɑ\u0303", "ɔ\u0303", *"ptkbdɡfsʃvzʒmnɲlʁjw"]
NASAL = {"e\u0303": "ɛ\u0303", "a\u0303": "ɑ\u0303", "o\u0303": "ɔ\u0303", "ø\u0303": "ɛ\u0303", "ŋ": "n"}  # after ALIKE; "un" counts as "in"


def fetch(name: str) -> Path:
    """Download a file once, and refuse it if it is not exactly the expected one."""
    url, sha256 = FILES[name]
    path = CACHE / f"{name}{Path(url).suffix}"
    if not path.exists():
        CACHE.mkdir(exist_ok=True)
        partial = path.with_suffix(".part")
        subprocess.run(["curl", "--location", "--fail", "--silent", "--show-error", "--retry", "6", "--retry-delay", "5",
                        "--retry-all-errors", "--output", partial, url], check=True)
        partial.rename(path)
    with path.open("rb") as file:
        found = hashlib.file_digest(file, "sha256").hexdigest()
    if found != sha256:
        raise SystemExit(f"{path} is not the expected file: {found}")
    return path


# ---------- 1. Smaller numbers ----------

def in_eight_bits() -> onnx.ModelProto:
    """The model with one byte per number. Multiplications work on the bytes directly, which is also faster."""
    weights = load_file(fetch("weights"))
    model = onnx.load(fetch("graph"))
    graph = model.graph
    next(entry for entry in model.opset_import if entry.domain == "").version = 21
    first, nodes, unused = [], [], set()

    def add(array: np.ndarray, name: str) -> str:
        graph.initializer.append(numpy_helper.from_array(np.ascontiguousarray(array), name))
        return name

    for node in graph.node:
        if node.op_type != "MatMulNBits":
            nodes.append(node)
            continue
        key = node.name.strip("/").rsplit("/", 1)[0].replace("/", ".")
        weight = weights[f"{key}.weight"].T.astype(np.float32)
        scale = np.abs(weight).max(axis=0) / 127  # one scale per output
        add(np.clip(np.round(weight / scale), -127, 127).astype(np.int8), f"{key}.bytes")
        add(np.zeros(len(scale), np.int8), f"{key}.zero")
        add(scale.astype(np.float32), f"{key}.scale")
        unused |= {node.input[1], node.input[2]}
        source, result = node.input[0], node.output[0]
        nodes += [
            helper.make_node("DynamicQuantizeLinear", [source], [f"{result}_q", f"{result}_qs", f"{result}_qz"]),
            helper.make_node("MatMulInteger", [f"{result}_q", f"{key}.bytes", f"{result}_qz", f"{key}.zero"], [f"{result}_i"]),
            helper.make_node("Cast", [f"{result}_i"], [f"{result}_f"], to=TensorProto.FLOAT),
            helper.make_node("Mul", [f"{result}_qs", f"{key}.scale"], [f"{result}_s"]),
            helper.make_node("Mul", [f"{result}_f", f"{result}_s"], [result]),
        ]
    for tensor in [t for t in graph.initializer if t.data_type == TensorProto.FLOAT and len(t.dims) == 3 and t.dims[0] > 1]:
        weight = numpy_helper.to_array(tensor)  # a convolution: stored in bytes, unpacked once when the model starts
        scale = np.maximum(np.abs(weight).reshape(len(weight), -1).max(axis=1), 1e-9) / 127
        name = tensor.name
        first.append(helper.make_node("DequantizeLinear", [
            add(np.clip(np.round(weight / scale[:, None, None]), -127, 127).astype(np.int8), f"{name}_bytes"),
            add(scale.astype(np.float32), f"{name}_scale"), add(np.zeros(len(scale), np.int8), f"{name}_zero")], [name], axis=0))
        unused.add(name)
    kept = [tensor for tensor in graph.initializer if tensor.name not in unused]
    del graph.initializer[:], graph.node[:]
    graph.initializer.extend(kept)
    graph.node.extend(first + nodes)
    return model


def layer_name(model: onnx.ModelProto) -> str:
    """The output of the layer that gives the second opinion."""
    ends = [name for node in model.graph.node for name in node.output if name.endswith("final_layer_norm/LayerNormalization_output_0")]
    assert len(ends) == 12
    return ends[LAYER - 1]


# ---------- 2. The second opinion ----------

def sounds(ipa: str) -> list[str]:
    """The sounds of a sentence, with a nasal vowel as one sound."""
    found = []
    for symbol in unicodedata.normalize("NFD", ipa):
        if symbol == "\u0303" and found:
            found[-1] += symbol
        elif symbol in NUMBER:
            found.append(NAMES[NUMBER[symbol]])
    return found


def speech():
    """Every training recording, with the sounds that its text should have (by eSpeak NG, which is part of Piper)."""
    from piper_tts.phonemize_espeak import EspeakPhonemizer
    say = EspeakPhonemizer()
    for name, text in (("books", "transcript"), ("africa", "sentence")):
        for row in pyarrow.parquet.read_table(fetch(name), columns=["audio", text]).to_pylist():
            audio, rate = soundfile.read(io.BytesIO(row["audio"]["bytes"]))
            assert rate == RATE
            yield audio, sounds("".join("".join(sentence) for sentence in say.phonemize("fr", row[text])))


def moments(scores: np.ndarray, wanted: list[str]) -> tuple[list[tuple[int, float]], float]:
    """When each sound is said and how sure that is, by the most likely way through the sentence (Viterbi). Also: how well it all fits."""
    numbers = [(position, NUMBER[symbol]) for position, sound in enumerate(wanted) for symbol in sound]
    states = [0] + [state for _, number in numbers for state in (number, 0)]
    here = scores[:, states]
    may_skip = np.array([i > 1 and state != 0 and state != states[i - 2] for i, state in enumerate(states)])
    best = np.full(len(states), -1e9)
    best[:2] = here[0, :2]
    back = np.zeros(here.shape, int)
    for time in range(1, len(here)):
        ways = np.stack([best, np.r_[-1e9, best[:-1]], np.where(may_skip, np.r_[-1e9, -1e9, best[:-2]], -1e9)])
        back[time] = ways.argmax(axis=0)
        best = ways.max(axis=0) + here[time]
    state = len(states) - (1 if best[-1] > best[-2] else 2)
    total, path = best[state], np.zeros(len(here), int)
    for time in range(len(here) - 1, -1, -1):
        path[time] = state
        state -= back[time, state]
    when = []
    for position in range(len(wanted)):
        times = [time for time, state in enumerate(path) if state % 2 and numbers[state // 2][0] == position]
        when.append((int(np.mean(times)), float(np.mean([here[time, path[time]] for time in times]))))
    return when, total / len(wanted)


def begin(file: str, layer: str):
    global session, wanted_layer
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 1
    session, wanted_layer = onnxruntime.InferenceSession(file, options, providers=["CPUExecutionProvider"]), layer


def examples(job: tuple[np.ndarray, list[str]]) -> tuple[np.ndarray, np.ndarray] | None:
    """What the layer shows at the moments when it is clear which sound is said, and the number of that sound in EARLY."""
    audio, wanted = job
    audio = np.pad(audio, MARGIN)
    audio = (audio - audio.mean()) / np.sqrt(audio.var() + 1e-7)
    logits, shown = session.run(["logits", wanted_layer], {"input_values": audio[None].astype(np.float32)})
    logits, shown = logits[0].astype(np.float64), shown[0].astype(np.float32)
    logits -= np.logaddexp.reduce(logits, axis=1, keepdims=True)
    scores = np.full((len(logits), len(NAMES)), -99.0)
    for symbol, column in VOCAB.items():
        if column < logits.shape[1]:
            number = NUMBER.get(symbol, 0)
            scores[:, number] = np.logaddexp(scores[:, number], logits[:, column])
    if not wanted or 1.3 * len(wanted) > len(scores):
        return None
    when, fit = moments(scores, wanted)
    if fit < -1:  # the speaker says something else than the text
        return None
    labels = np.full(len(scores), -1)
    for i, (time, sure) in enumerate(when):
        sound = NASAL.get(wanted[i], wanted[i])
        if sure < -0.7 or sound not in EARLY:
            continue
        earliest = max(0, time - 2, (when[i - 1][0] + time + 1) // 2 if i else 0)  # up to 40 ms on either side, but not into another sound
        latest = min(len(scores) - 1, time + 2, (when[i + 1][0] + time) // 2 if i + 1 < len(when) else len(scores))
        labels[earliest : latest + 1] = EARLY.index(sound)
    labels[: max(0, when[0][0] - 7)] = 0
    labels[when[-1][0] + 8 :] = 0
    rng = np.random.default_rng(len(audio))
    use = (labels > 0) | ((labels == 0) & (rng.random(len(labels)) < 0.15))  # silence is easy: a little is enough
    return shown[use], labels[use]


def train(inputs: np.ndarray, labels: np.ndarray, rounds: int = 6, batch: int = 1024) -> tuple[np.ndarray, np.ndarray]:
    """A linear classifier (softmax regression, trained with Adam). Rare sounds count more. Returns its factors and offsets."""
    rng = np.random.default_rng(0)
    mean, spread = inputs.mean(axis=0), inputs.std(axis=0) + 1e-3
    inputs = np.c_[(inputs - mean) / spread, np.ones(len(inputs), np.float32)].astype(np.float32)
    count = np.bincount(labels, minlength=len(EARLY))
    worth = 1 / np.sqrt(count / count.mean() + 0.05)
    factors = np.zeros((inputs.shape[1], len(EARLY)), np.float32)
    slow, square, step = np.zeros_like(factors), np.zeros_like(factors), 0
    for turn in range(rounds):
        for chosen in np.array_split(rng.permutation(len(inputs)), len(inputs) // batch):
            scores = inputs[chosen] @ factors
            chance = np.exp(scores - scores.max(axis=1, keepdims=True))
            chance /= chance.sum(axis=1, keepdims=True)
            chance[np.arange(len(chosen)), labels[chosen]] -= 1
            slope = inputs[chosen].T @ (chance * worth[labels[chosen]][:, None]) / len(chosen) + 1e-4 * factors
            step += 1
            slow = 0.9 * slow + 0.1 * slope
            square = 0.999 * square + 0.001 * slope**2
            factors -= (2e-3 * (1 - turn / rounds) + 1e-4) * (slow / (1 - 0.9**step)) / (np.sqrt(square / (1 - 0.999**step)) + 1e-8)
    right = (inputs @ factors).argmax(axis=1) == labels
    print(f"second opinion: {len(labels)} moments, {100 * right.mean():.1f}% right on what it was trained with", flush=True)
    own = factors[:-1] / spread[:, None]  # so that the app need not scale the input
    return own.astype(np.float32), (factors[-1] - mean @ own).astype(np.float32)


# ---------- 3. The files of the app ----------

def plan_of(model: bytes) -> bytes:
    """The model without its large tables of numbers. For each table, the plan says where in `model` it is ("external data" in
    ONNX). The runtime then fetches one table after another, instead of keeping the whole model next to its own copy."""
    plan = onnx.load_from_string(model)
    place = 0
    for table in plan.graph.initializer:
        if len(table.raw_data) < 1024:
            continue
        place = model.index(table.raw_data, place)
        set_external_data(table, location="model", offset=place, length=len(table.raw_data))
        table.ClearField("raw_data")
    return plan.SerializeToString()


def write(model: bytes):
    """Everything that the app needs, and the list of what it downloads first."""
    OUT.mkdir(exist_ok=True)
    with tarfile.open(fetch("runtime")) as package:
        program, runtime = (package.extractfile(f"package/dist/{name}").read() for name in ("ort.wasm.bundle.min.mjs", "ort-wasm-simd-threaded.wasm"))
    (OUT / "ort.wasm.bundle.min.mjs").write_bytes(program)  # small: loaded with the page's own code
    size = -(-len(model) // PARTS)
    files = {"model.onnx": plan_of(model)}  # the worker expects the plan first and the program last
    files |= {f"model-{part + 1}.bin": model[part * size : (part + 1) * size] for part in range(PARTS)}
    files["ort-wasm-simd-threaded.wasm"] = runtime
    for name, data in files.items():
        (OUT / name).write_bytes(data)
    listed = [{"name": name, "size": len(data), "sha256": hashlib.sha256(data).hexdigest()} for name, data in files.items()]
    (OUT / "files.json").write_text("[\n" + ",\n".join(f"  {json.dumps(file)}" for file in listed) + "\n]\n", encoding="utf-8")
    print(f"{sum(file['size'] for file in listed) / 1e6:.1f} MB to download, of which the model is {len(model) / 1e6:.1f} MB")


def build() -> bytes:
    model = in_eight_bits()
    layer = layer_name(model)
    model.graph.output.append(helper.make_tensor_value_info(layer, TensorProto.FLOAT, None))
    onnx.save(model, CACHE / "eight-bits.onnx")
    with multiprocessing.Pool(4, begin, (str(CACHE / "eight-bits.onnx"), layer)) as pool:
        found = [example for example in pool.imap(examples, speech(), chunksize=4) if example]
    print(f"{len(found)} recordings used", flush=True)
    factors, offsets = train(np.concatenate([shown for shown, _ in found]), np.concatenate([labels for _, labels in found]))
    del model.graph.output[-1]
    model.graph.initializer.extend([numpy_helper.from_array(factors, "early.factors"), numpy_helper.from_array(offsets, "early.offsets")])
    model.graph.node.extend([helper.make_node("MatMul", [layer, "early.factors"], ["early.sum"]), helper.make_node("Add", ["early.sum", "early.offsets"], ["early"])])
    model.graph.output.append(helper.make_tensor_value_info("early", TensorProto.FLOAT, ["batch", "moments", len(EARLY)]))
    onnx.checker.check_model(model)
    return model.SerializeToString()


if __name__ == "__main__":
    write(build())
