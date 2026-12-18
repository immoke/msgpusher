import React, { useCallback, useEffect, useState } from 'react';
import { Button, Dropdown, Form, Pagination, Table } from 'semantic-ui-react';
import { API, showError } from '../helpers';

const sizes = [10, 20, 30, 50, 100, 300, 500];
const options = sizes.map((value) => ({
  key: value,
  value,
  text: `每页 ${value} 条`,
}));

function pageSize(cookie) {
  const stored = document.cookie
    .split('; ')
    .find((part) => part.startsWith(cookie + '='));
  const size = Number(stored?.split('=')[1]);
  return sizes.includes(size) ? size : 10;
}

export function usePagedList(resource) {
  const cookie = 'msgpusher_' + resource + '_page_size';
  const [params, setParams] = useState(() => ({
    p: 0,
    page_size: pageSize(cookie),
    keyword: '',
    sort: 'id',
    order: 'desc',
  }));
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((n) => n + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      try {
        const path =
          '/api/' + resource + '/' + (params.keyword ? 'search' : '');
        const response = await API.get(path, {
          params,
          signal: controller.signal,
        });
        if (!response || controller.signal.aborted) return;
        const { success, data, total, message } = response.data;
        if (!success) {
          showError(message);
          return;
        }
        // Deleting the final record on a page may remove the page itself.
        const lastPage = Math.max(0, Math.ceil(total / params.page_size) - 1);
        if (params.p > lastPage) {
          setParams((prev) => ({ ...prev, p: lastPage }));
          return;
        }
        setTotal(total);
        setRows(data);
      } catch (err) {
        if (!controller.signal.aborted) showError(err);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [params, resource, revision]);

  const search = useCallback((keyword) => {
    setParams((prev) => ({ ...prev, p: 0, keyword: keyword.trim() }));
  }, []);

  const changeSize = (_, { value }) => {
    document.cookie = `${cookie}=${value}; Max-Age=31536000; Path=/; SameSite=Lax`;
    setParams((prev) => ({ ...prev, p: 0, page_size: value }));
  };

  const sortBy = (column) => {
    setParams((prev) => ({
      ...prev,
      p: 0,
      sort: column,
      order: prev.sort === column && prev.order === 'asc' ? 'desc' : 'asc',
    }));
  };

  return {
    params,
    rows,
    setRows,
    loading,
    total,
    refresh,
    search,
    changeSize,
    sortBy,
    changePage: (_, { activePage }) =>
      setParams((prev) => ({ ...prev, p: activePage - 1 })),
  };
}

export function ListToolbar({ list, placeholder }) {
  const [value, setValue] = useState('');
  const { search, params, loading } = list;
  useEffect(() => {
    if (value.trim() === params.keyword) return;
    const timer = setTimeout(() => search(value), 350);
    return () => clearTimeout(timer);
  }, [value, params.keyword, search]);

  return (
    <div className='list-toolbar'>
      <Form onSubmit={() => search(value)}>
        <Form.Input
          fluid
          placeholder={placeholder}
          aria-label={placeholder}
          loading={loading}
          value={value}
          action={
            <Button primary type='submit'>
              搜索
            </Button>
          }
          onChange={(_, { value }) => setValue(value)}
        />
      </Form>
      <Dropdown
        selection
        compact
        aria-label='每页条数'
        options={options}
        value={params.page_size}
        onChange={list.changeSize}
      />
    </div>
  );
}

export function ListHeader({ list, columns }) {
  return (
    <Table.Header>
      <Table.Row>
        {Object.entries(columns).map(([key, title]) => (
          <Table.HeaderCell
            key={key}
            sorted={
              list.params.sort === key
                ? list.params.order === 'asc'
                  ? 'ascending'
                  : 'descending'
                : undefined
            }
            onClick={() => list.sortBy(key)}
          >
            {title}
          </Table.HeaderCell>
        ))}
        <Table.HeaderCell>操作</Table.HeaderCell>
      </Table.Row>
    </Table.Header>
  );
}

export function ListPages({ list }) {
  return (
    <div className='list-pages'>
      <span>共 {list.total} 条</span>
      <Pagination
        activePage={list.params.p + 1}
        onPageChange={list.changePage}
        size='small'
        siblingRange={1}
        totalPages={Math.max(1, Math.ceil(list.total / list.params.page_size))}
      />
    </div>
  );
}
