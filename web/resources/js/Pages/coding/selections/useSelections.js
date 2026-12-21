import { reactive, toRaw, toRefs } from 'vue';
import { usePage } from '@inertiajs/vue3';
import { Selections } from './Selections.js';
import { Codes } from '../../../domain/codes/Codes.js';

const state = reactive({
  selected: null,
  current: null,
  toDelete: [],
});

export const useSelections = () => {
  const { projectId, source } = usePage().props;
  const sourceId = source?.id;
  const key = `${projectId}-${sourceId}`;
  const { selected, toDelete, current } = toRefs(state);
  const selectionStore = Selections.by(key);
  const codeStore = Codes.by(key);
  const select = ({ code, parent }) => {
    state.selected = { code, parent };
    return true;
  };
  const createSelection = async ({ code, index, length, text }) => {
    if (!length || !code?.id) {
      return;
    }

    const start = index;
    const end = start + length;
    const { response, error } = await Selections.store({
      projectId,
      sourceId,
      code,
      start,
      end,
      text,
    });

    if (error) throw error;
    if (response.status >= 400) throw new Error(response.data.message);

    // Code creation can pass a raw object, and a source refresh can replace it.
    let storedCode;
    try {
      storedCode = codeStore.entry(code.id);
    } catch {
      // A successful save can outlive the code's presence in this store.
      storedCode = code;
    }
    const selection = {
      id: response.data.selection.id,
      start,
      end,
      length,
      text,
      code: toRaw(storedCode), // Keep the selection serializable for Inertia.
    };
    const [added] = selectionStore.add(selection);
    if (!added) {
      return toRaw(selectionStore.entry(selection.id));
    }

    storedCode.text ??= [];
    storedCode.text.push(selection);
    return selection;
  };
  const deleteSelection = async (selection) => {
    const sourceId = source.id;
    const codeId =
      selection?.code?.id ??
      selection?.code_id ??
      selection?.codeId ??
      selection?.linkedCodeId ??
      selection?.code?.code_id ??
      null;

    if (!codeId) {
      const { response, error } = await Selections.deleteOrphan({
        projectId,
        sourceId,
        selection,
      });
      return !error && response.status < 400;
    }

    let code = null;
    try {
      code = codeStore.entry(codeId);
    } catch {
      code = selection.code ?? null;
    }
    if (!code) {
      code = { id: codeId, text: [] };
    }

    const { response, error } = await Selections.delete({
      projectId,
      selection,
      code,
      sourceId,
    });
    return !error && response.status < 400;
  };
  const markToDelete = (codes) => {
    state.toDelete = codes;
  };
  const markCurrentByCodeId = (selection) => {
    state.current = selection;
  };
  const reassignCode = async ({ selection, code }) => {
    await Selections.reassign({ projectId, selection, code, source });
  };
  return {
    selected,
    select,
    createSelection,
    deleteSelection,
    current,
    toDelete,
    markToDelete,
    markCurrentByCodeId,
    reassignCode,
  };
};
