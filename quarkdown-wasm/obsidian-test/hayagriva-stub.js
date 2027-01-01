// shortcut: the 5.8 MB bibliography engine is left out of the test build; bibliographies show an error box. Bundle hayagriva-wasm if they are needed.
export default class Bibliographer {
  constructor() { throw new Error('Bibliographies are not available in this test build.'); }
}
export { Bibliographer };
