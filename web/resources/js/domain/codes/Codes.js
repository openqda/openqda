import { AbstractStore } from '../../state/AbstractStore.js';
import { createStoreRepository } from '../../state/StoreRepository.js';
import { request } from '../../utils/http/BackendRequest.js';
import { randomUUID } from '../../utils/random/randomUUID.js';
import { toRaw } from 'vue';

class CodeStore extends AbstractStore {
  withChildren(codeId) {
    const codes = [];
    const code = this.entry(codeId);
    codes.push(code);
    if (code.children?.length) {
      code.children.forEach((child) => {
        codes.push(...this.withChildren(child.id));
      });
    }
    return codes;
  }

  toggle(codeId) {
    const entry = this.entry(codeId);
    return this.active(codeId, !entry.active);
  }

  active(codeId, value) {
    const codes = this.withChildren(codeId);
    codes.forEach((code) => {
      code.active = value;
    });
    this.observable.run('updated', codes);
    this.observable.run('changed', { type: 'updated', docs: codes });
    return codes;
  }

  init(docs, { notes = [], preferences, hiddenCodebooks = new Set() }) {
    const codeList = [];
    const toClean = [];
    const notesByCodeId = {};
    notes.forEach((note) => {
      if (note.type === 'code') {
        if (!notesByCodeId[note.target]) {
          notesByCodeId[note.target] = [];
        }
        // we use toRaw here, because
        // we will otherwise get the "cannot clone proxy object"
        // error when we try to navigate away
        notesByCodeId[note.target].push(toRaw(note));
      }
    });
    if (this.size.value === 0 && docs.length > 0) {
      const parseCodes = (codes, parent = null) => {
        codes.forEach((code) => {
          if (typeof code.codebook === 'undefined' || code.codebook === null) {
            toClean.push({
              id: code.id,
              name: code.name,
              ref: code.codebook,
              type: 'code',
              reason: 'Linked codebook not found.',
              actions: [
                {
                  name: 'Delete Code',
                  type: 'delete',
                  fn: () => alert('not implemented :-('),
                },
              ],
            });
          } else {
            const prefActive =
              preferences?.[code.codebook]?.visibility?.[code.id];
            code.active =
              !hiddenCodebooks.has(code.codebook) && (prefActive ?? true);
            code.parent = parent;
            code.order = getOrder(code.codebook);
            code.order = getOrder(code.codebook);
            code.notes = notesByCodeId[code.id] ?? [];
            codeList.push(code);
            if (code.children?.length) {
              parseCodes(code.children, code);
            }
          }
        });
      };
      parseCodes(docs);
      this.add(...codeList);
    }
    return { added: codeList, clean: toClean };
  }
}

const orders = {};
const getOrder = (codebook) => {
  if (!(codebook in orders)) {
    orders[codebook] = 0;
  }
  return orders[codebook]++;
};

export const Codes = createStoreRepository({
  key: 'store/codes',
  factory: (options) => new CodeStore(options),
});

Codes.create = async ({
  projectId,
  sourceId,
  title,
  name,
  description,
  codebookId,
  parentId,
  color,
}) => {
  const key = sourceId ? `${projectId}-${sourceId}` : `${projectId}`;
  const store = Codes.by(key);
  const code = {
    id: randomUUID(),
    text: [],
    color,
    active: true, // TODO respect coebook active state
    description,
    editable: true,
    codebook: parseInt(codebookId, 10), //somehow int works and not string
    title, // backwards-compat
    name: name ?? title,
    children: [],
    order: toRaw(store.size.value),
  };

  const body = { ...code };
  if (parentId) {
    body.parent_id = parentId;
  }

  const { response, error } = await request({
    url: route('coding.store', { project: projectId }),
    type: 'post',
    body,
  });

  if (!error && response?.status < 400) {
    code.id = response.data.id;
    if (parentId) {
      const parent = store.entry(parentId);
      // push the code to the reactive parent before
      // it is converted to raw or we loose the reactive update
      // reflected in the code tree
      parent.children.push(code);

      // we use toRaw here, because
      // we will otherwise get the "cannot clone proxy object"
      // error when we try to navigate away
      code.parent = parent ? toRaw(parent) : null;
      code.active = code.parent.active;
    }

    store.add(code);
  }
  return { response, error, code };
};

Codes.delete = ({ projectId, code }) => {
  return request({
    url: route('coding.destroy', { project: projectId, code: code.id }),
    type: 'delete',
  });
};

Codes.update = ({
  projectId,
  code,
  title,
  name,
  description,
  color,
  parent,
}) => {
  const body = {};
  if (title || name) {
    body.title = title ?? name;
  }
  if (description) body.description = description;
  if (color) body.color = color;
  if (parent) body.parent_id = toRaw(parent.id);
  if (parent === null) body.parent_id = null;
  return request({
    url: route('coding.update-attribute', {
      project: projectId,
      code: code.id,
    }),
    type: 'patch',
    body,
  });
};

Codes.removeParent = ({ projectId, code }) => {
  return request({
    url: route('coding.remove-parent', { project: projectId, code: code.id }),
    type: 'post',
  });
};

Codes.upHierarchy = ({ projectId, code }) => {
  return request({
    url: route('coding.up-hierarchy', { project: projectId, code: code.id }),
    type: 'post',
  });
};

Codes.addChild = ({ projectId, child }) => {
  /**
     id: localId,
     title: title,
     color: currentCode.color,
     codebook: currentCode.codebook,
     children: [],
     editable: true, // make the title of the code editable already
     showText: false,
     dropdownOpen: false,
     justOpened: false,
     text: [],
     parent_id: currentCode.id,
     description: '',
     showEditDescription: false,
     showDescription: false,
     */
  return request({
    url: route('coding.store', { project: projectId }),
    type: 'post',
    body: child,
  });
};

Codes.sort = (a, b) => Number(a.active) - Number(b.active);
