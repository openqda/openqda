import { computed, toRaw } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Codes } from '../../../domain/codes/Codes.js';
import { request } from '../../../utils/http/BackendRequest.js';
import { Selections } from './Selections.js';
import { useSelections } from './useSelections.js';

const page = vi.hoisted(() => ({ props: {} }));

vi.mock('@inertiajs/vue3', () => ({ usePage: () => page }));
vi.mock('../../../utils/http/BackendRequest.js', () => ({ request: vi.fn() }));

const selectionId = 'selection-601';
const savedSelection = {
  response: { status: 200, data: { selection: { id: selectionId } } },
};
let projectId = 90;
const sourceId = 101;
const codeId = 601;

describe('adding a selection to a code', () => {
  beforeEach(() => {
    projectId++;
    page.props = { projectId, source: { id: sourceId } };
    vi.mocked(request).mockReset();
    vi.stubGlobal(
      'route',
      (_, { project }) => '/projects/' + project + '/codes'
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('updates the count for a newly created in-vivo code', async () => {
    vi.mocked(request)
      .mockResolvedValueOnce({
        response: { status: 201, data: { id: codeId } },
      })
      .mockResolvedValueOnce(savedSelection);
    const { code } = await Codes.create({
      projectId,
      sourceId,
      title: 'Synthetic',
      color: '#0000ff',
      codebookId: 27,
    });
    const key = projectId + '-' + sourceId;
    const storedCode = Codes.by(key).entry(codeId);
    const count = computed(() => storedCode.text.length);
    expect(count.value).toBe(0);

    const selection = await useSelections().createSelection({
      code,
      index: 0,
      length: 9,
      text: 'Synthetic',
    });

    expect(count.value).toBe(1);
    expect(storedCode.text[0].id).toBe(selectionId);
    expect(Selections.by(key).entry(selectionId).text).toBe('Synthetic');
    expect(selection.code).toBe(toRaw(storedCode));
    expect(structuredClone(selection).code.id).toBe(codeId);
  });

  it('uses the replacement code if the source refreshes while saving', async () => {
    let completeSave;
    vi.mocked(request).mockImplementationOnce(
      () => new Promise((resolve) => (completeSave = resolve))
    );
    const key = projectId + '-' + sourceId;
    const codes = Codes.by(key);
    const original = { id: codeId, name: 'Before refresh', text: [] };
    codes.add(original);
    const pending = useSelections().createSelection({
      code: original,
      index: 0,
      length: 9,
      text: 'Synthetic',
    });

    codes.remove(codeId);
    codes.add({ id: codeId, name: 'After refresh', text: [] });
    completeSave(savedSelection);
    const selection = await pending;
    const refreshed = codes.entry(codeId);

    expect(selection.code).toBe(toRaw(refreshed));
    expect(refreshed.text.map(({ id }) => id)).toEqual([selectionId]);
    expect(original.text).toEqual([]);
  });

  it('does not count a selection twice if a refresh already loaded it', async () => {
    let completeSave;
    vi.mocked(request).mockImplementationOnce(
      () => new Promise((resolve) => (completeSave = resolve))
    );
    const key = projectId + '-' + sourceId;
    const codes = Codes.by(key);
    const original = { id: codeId, text: [] };
    codes.add(original);
    const pending = useSelections().createSelection({
      code: original,
      index: 0,
      length: 9,
      text: 'Synthetic',
    });

    const refreshed = { id: codeId, text: [] };
    const loaded = {
      id: selectionId,
      start: 0,
      end: 9,
      text: 'Synthetic',
      code: refreshed,
    };
    refreshed.text.push(loaded);
    codes.remove(codeId);
    codes.add(refreshed);
    Selections.by(key).add(loaded);
    completeSave(savedSelection);

    expect(await pending).toBe(loaded);
    expect(codes.entry(codeId).text.map(({ id }) => id)).toEqual([selectionId]);
    expect(Selections.by(key).size.value).toBe(1);
  });
  it('keeps the successful selection when its code leaves the store', async () => {
    let completeSave;
    vi.mocked(request).mockImplementationOnce(
      () => new Promise((resolve) => (completeSave = resolve))
    );
    const key = projectId + '-' + sourceId;
    const codes = Codes.by(key);
    const original = { id: codeId, text: [] };
    codes.add(original);
    const pending = useSelections().createSelection({
      code: original,
      index: 0,
      length: 9,
      text: 'Synthetic',
    });

    codes.remove(codeId);
    completeSave(savedSelection);
    const selection = await pending;

    expect(selection.code).toBe(original);
    expect(original.text).toEqual([selection]);
    expect(Selections.by(key).entry(selectionId).text).toBe('Synthetic');
    expect(codes.size.value).toBe(0);
  });
});
