/** JSON compatto con una gara per riga: file leggero e differenze Git ancora leggibili. */
export function serializeFeed(feed) {
  const entries = Object.entries(feed).filter(([, value]) => value !== undefined);
  return `{\n${entries.map(([key, value]) => {
    const body = Array.isArray(value) && value.length
      ? `[\n${value.map(item => JSON.stringify(item)).join(',\n')}\n]` : JSON.stringify(value);
    return `${JSON.stringify(key)}:${body}`;
  }).join(',\n')}\n}\n`;
}
