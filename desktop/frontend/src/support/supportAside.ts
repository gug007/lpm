// Resolves once the support window has stepped out of the picture: after two
// frames, or soon anyway, as a covered window draws none.
export const steppedAside = () =>
  new Promise<void>((done) => {
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
    setTimeout(done, 100);
  });
