// Reads the lesson files. Each one is fetched once per visit.
const loaded = new Map();

export function read(path) {
  if (!loaded.has(path)) {
    const request = fetch(path).then((response) => {
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      return response.json();
    });
    request.catch(() => loaded.delete(path)); // so that trying again can work
    loaded.set(path, request);
  }
  return loaded.get(path);
}
