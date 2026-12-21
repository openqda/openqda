import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import { nextTick, ref } from 'vue';
import { afterEach, expect, test, vi } from 'vitest';
import { Selections } from '../selections/Selections.js';
import { useSelections } from '../selections/useSelections.js';
import CodingContextMenu from './CodingContextMenu.vue';
import { useContextMenu } from './useContextMenu.js';

vi.mock('@inertiajs/vue3', async (importOriginal) => ({
  ...(await importOriginal()),
  usePage: () => ({
    props: {
      projectId: 'project',
      source: { id: 'source' },
      auth: { user: { id: 'researcher' } },
    },
  }),
}));

vi.mock('../../../domain/codes/useCodes', () => ({
  useCodes: () => ({
    codes: ref([
      { id: 'a', name: 'First new code', color: '#ffffff', active: true },
      { id: 'b', name: 'Second new code', color: '#ffffff', active: true },
    ]),
  }),
}));

vi.mock('../tree/NoteList.vue', () => ({ default: { render: () => null } }));

const contextMenu = useContextMenu();
const { markToDelete } = useSelections();
const first = {
  id: 'first',
  start: 0,
  end: 5,
  text: 'First excerpt',
  code: { id: 'one', name: 'Existing code A', color: '#ffffff' },
};
const second = {
  id: 'second',
  start: 10,
  end: 20,
  text: 'Second excerpt',
  code: { id: 'two', name: 'Existing code B', color: '#ffffff' },
};

const openFor = async (selection) => {
  markToDelete([selection]);
  contextMenu.open(null);
  await nextTick();
};

afterEach(() => {
  cleanup();
  contextMenu.close();
  markToDelete([]);
  vi.restoreAllMocks();
});

test.each([true, false])(
  'reassignment follows the newly opened selection (first reassignment completed: %s)',
  async (completeFirst) => {
    const reassign = vi.spyOn(Selections, 'reassign').mockResolvedValue();
    const { getByRole, getByTitle, getByText, queryByText } =
      render(CodingContextMenu);
    const reassignButton = () =>
      getByTitle('Reassign another code to this selection');

    await openFor(first);
    await fireEvent.click(reassignButton());
    getByText('Reassign another code to 0:5');

    if (completeFirst) {
      await fireEvent.click(getByRole('button', { name: 'First new code' }));
      await waitFor(() => expect(contextMenu.isOpen.value).toBe(false));
      expect(reassign).toHaveBeenLastCalledWith(
        expect.objectContaining({ selection: first })
      );
    }

    await openFor(second);
    expect(queryByText('Reassign another code to 0:5')).toBeNull();
    getByText(second.text);
    await fireEvent.click(reassignButton());
    getByText('Reassign another code to 10:20');
    await fireEvent.click(getByRole('button', { name: 'Second new code' }));
    expect(reassign).toHaveBeenLastCalledWith(
      expect.objectContaining({
        selection: second,
        code: expect.objectContaining({ id: 'b' }),
      })
    );
  }
);
