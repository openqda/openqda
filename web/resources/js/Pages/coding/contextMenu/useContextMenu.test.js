import { describe, expect, it } from 'vitest';
import { getContextMenuBounds } from './useContextMenu';

describe('getContextMenuBounds', () => {
  it('keeps the requested position when the menu fits', () => {
    const bounds = getContextMenuBounds({
      x: 900,
      y: 300,
      viewportWidth: 1800,
      viewportHeight: 900,
    });

    expect(bounds).toEqual({ left: 675, top: 300, width: 450, maxHeight: 300 });
  });

  it('keeps the full scrollable menu inside the viewport near the bottom', () => {
    const bounds = getContextMenuBounds({
      x: 500,
      y: 730,
      viewportWidth: 1280,
      viewportHeight: 720,
    });

    expect(bounds).toEqual({ left: 0, top: 480, width: 1280, maxHeight: 240 });
  });

  it('fits small viewport and touch anchor values outside its top edge', () => {
    const bounds = getContextMenuBounds({
      x: 500,
      y: -20,
      viewportWidth: 390,
      viewportHeight: 600,
    });

    expect(bounds).toEqual({ left: 0, top: 0, width: 390, maxHeight: 400 });
  });
});
