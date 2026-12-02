import { describe, test } from '../harness';

const NO_WORKLETS = 'needs a worklet runtime, which NitroUI does not have';

describe('tgfx worklet-created scenes', () => {
  test.skip(
    'the UI runtime builds a scene pixel-identical to the JS build',
    NO_WORKLETS,
  );
  test.skip(
    'a background worklet runtime builds and renders a scene',
    NO_WORKLETS,
  );
  test.skip(
    'an image and a runtime shader render from a worklet-built scene',
    NO_WORKLETS,
  );
});
