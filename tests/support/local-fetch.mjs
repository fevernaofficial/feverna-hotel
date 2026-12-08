// The test server can talk to its loopback mail fixture, never to a real provider.
const fetchLocal = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1") {
    throw new Error("Regression server blocked a non-local request.");
  }
  return fetchLocal(input, init);
};
