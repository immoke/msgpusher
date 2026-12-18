import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { API } from '../helpers';
import { usePagedList, ListToolbar } from './PagedList';

jest.mock('../helpers', () => ({
  API: { get: jest.fn() },
  showError: jest.fn(),
}));

let root, list, container;
const resources = ['message', 'channel', 'webhook'];

function Page({ resource }) {
  list = usePagedList(resource);
  return <ListToolbar list={list} placeholder='搜索' />;
}

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  API.get.mockResolvedValue({ data: { success: true, data: [], total: 2000 } });
  resources.forEach((resource) => {
    document.cookie =
      'msgpusher_' + resource + '_page_size=; Max-Age=0; Path=/';
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
  delete global.IS_REACT_ACT_ENVIRONMENT;
});

async function open(resource) {
  await act(async () =>
    root.render(<Page key={resource} resource={resource} />)
  );
}

test('independent persistent page sizes, invalid cookie fallback and all seven options', async () => {
  document.cookie = 'msgpusher_message_page_size=999; Path=/';
  for (const [index, resource] of resources.entries()) {
    await open(resource);
    expect(list.params.page_size).toBe(10);
    expect(
      Array.from(
        container.querySelectorAll('[role="option"]'),
        (el) => el.textContent
      )
    ).toEqual([10, 20, 30, 50, 100, 300, 500].map((n) => '每页 ' + n + ' 条'));
    await act(async () =>
      list.changeSize(null, { value: [20, 300, 500][index] })
    );
  }
  for (const [index, resource] of resources.entries()) {
    await open(resource);
    expect(list.params.page_size).toBe([20, 300, 500][index]);
  }
});

test('page changes and refresh retain search, changing size or sorting starts at page one', async () => {
  await open('webhook');
  await act(async () => list.search(' 中文#&+%_ '));
  await act(async () => list.changePage(null, { activePage: 3 }));
  await act(async () => list.refresh());
  expect(API.get).toHaveBeenLastCalledWith(
    '/api/webhook/search',
    expect.objectContaining({
      params: expect.objectContaining({ keyword: '中文#&+%_', p: 2 }),
    })
  );
  await act(async () => list.changeSize(null, { value: 100 }));
  expect(list.params).toMatchObject({
    p: 0,
    page_size: 100,
    keyword: '中文#&+%_',
  });
  await act(async () => list.sortBy('last_sent_time'));
  expect(list.params).toMatchObject({
    sort: 'last_sent_time',
    order: 'asc',
    p: 0,
  });
  await act(async () => list.search(''));
  expect(API.get).toHaveBeenLastCalledWith('/api/webhook/', expect.anything());
});
