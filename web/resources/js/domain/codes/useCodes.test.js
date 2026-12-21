import { afterEach, describe, expect, it, vi } from 'vitest';
import { router, usePage } from '@inertiajs/vue3';
import { request } from '../../utils/http/BackendRequest.js';
import { useCodes } from './useCodes.js';

vi.mock('@inertiajs/vue3', () => ({
  usePage: vi.fn(),
  router: { remember: vi.fn(), restore: vi.fn() },
}));
vi.mock('../../utils/http/BackendRequest.js', () => ({ request: vi.fn() }));

const codebookId = 12;
const makeCode = (id, name, children = []) => ({
  id,
  name,
  codebook: codebookId,
  children,
  text: [],
});

const visit = async (
  projectId,
  sourceId,
  codes,
  selections = [],
  preferences
) => {
  usePage.mockReturnValue({
    props: {
      auth: { user: { id: 1 } },
      projectId,
      source: { id: sourceId, selections },
      allCodes: codes,
      codebooks: [{ id: codebookId, name: 'Interview codes' }],
      notes: [],
      preferences,
    },
  });
  const coding = useCodes();
  await coding.initCoding();
  return coding;
};

describe('codebook data when switching sources', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows codes created on another source when returning', async () => {
    vi.stubGlobal('route', () => '/coding');
    request
      .mockResolvedValueOnce({ response: { status: 201, data: { id: 21 } } })
      .mockResolvedValueOnce({ response: { status: 201, data: { id: 22 } } });
    const create = (coding, title) =>
      coding.createCode({ title, color: '#123456', codebookId });

    const first = await visit(1, 101, []);
    await create(first, 'First code');
    expect(first.codes.value.map(({ name }) => name)).toEqual(['First code']);

    const second = await visit(1, 102, [makeCode(21, 'First code')]);
    await create(second, 'Second code');
    expect(second.codes.value.map(({ name }) => name)).toEqual([
      'First code',
      'Second code',
    ]);

    const returned = await visit(1, 101, [
      makeCode(21, 'First code'),
      makeCode(22, 'Second code'),
    ]);
    expect(returned.codes.value.map(({ name }) => name)).toEqual([
      'First code',
      'Second code',
    ]);
  });

  it('retains locally confirmed codes when Inertia restores older props', async () => {
    vi.stubGlobal('route', () => '/coding');
    request.mockResolvedValueOnce({
      response: { status: 201, data: { id: 24 } },
    });

    const first = await visit(3, 101, []);
    await first.createCode({ title: 'New code', color: '#123456', codebookId });
    await visit(3, 102, [makeCode(24, 'New code')]);

    router.restore.mockReturnValueOnce('3-101');
    const returned = await visit(3, 101, []);
    expect(returned.codes.value.map(({ name }) => name)).toEqual(['New code']);
  });

  it('keeps a hidden codebook inactive when updating its codes', async () => {
    const initial = await visit(4, 101, [makeCode(21, 'First code')]);
    await initial.toggleCodebook(initial.codebooks.value[0]);

    const returned = await visit(4, 101, [
      makeCode(21, 'First code'),
      makeCode(22, 'Second code'),
    ]);
    expect(returned.codebooks.value[0].active).toBe(false);
    expect(returned.codes.value.map(({ active }) => active)).toEqual([
      false,
      false,
    ]);
  });

  it('links selections to the current code hierarchy on return', async () => {
    const selection = (codeId) => ({
      id: 201,
      code_id: codeId,
      start_position: 1,
      end_position: 4,
    });
    await visit(
      2,
      101,
      [makeCode(21, 'Previous name'), makeCode(22, 'Deleted code')],
      [selection(21)]
    );
    await visit(2, 102, [makeCode(21, 'Updated name')]);

    const returned = await visit(
      2,
      101,
      [makeCode(23, 'Parent', [makeCode(21, 'Updated name')])],
      [selection(21)],
      {
        project: { codebooks: { [codebookId]: { visibility: { 21: false } } } },
      }
    );
    const [parent] = returned.codes.value;
    expect(returned.codes.value.map(({ name }) => name)).toEqual(['Parent']);
    const [child] = parent.children;
    expect(child.name).toBe('Updated name');
    expect(child.active).toBe(false);
    expect(child.parent).toBe(parent);
    expect(returned.selections.value[0].code).toBe(child);
  });
});
