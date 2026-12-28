// Reads the lesson files, each one once per visit, and gives back the memory of large files.
const loaded = new Map();

export function read(path) {
  if (!loaded.has(path)) {
    const request = fetch(path, { cache: 'no-cache' }).then((response) => { // ask whether it has changed: a lesson and the code must fit together
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      return response.json();
    });
    request.catch(() => loaded.delete(path)); // so that trying again can work
    loaded.set(path, request);
  }
  return loaded.get(path);
}

/** Give the memory of a large file back at once. The browser would do it as well, but later, and phones have little of it. */
export const release = (bytes) => { bytes.buffer.transfer?.(0); }; // older browsers do not know this, and wait
