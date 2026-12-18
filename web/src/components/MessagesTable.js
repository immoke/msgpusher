import React, { useEffect, useRef, useState } from 'react';
import { Button, Label, Modal, Popup, Table } from 'semantic-ui-react';
import {
  API,
  openPage,
  showError,
  showInfo,
  showSuccess,
  showWarning,
} from '../helpers';

import { usePagedList, ListToolbar, ListHeader, ListPages } from './PagedList';
import { renderTimestamp } from '../helpers/render';
import { Link } from 'react-router-dom';
import { marked } from 'marked';

function renderStatus(status) {
  switch (status) {
    case 1:
      return (
        <Label basic color='olive'>
          正在发送
        </Label>
      );
    case 2:
      return (
        <Label basic color='green'>
          发送成功
        </Label>
      );
    case 3:
      return (
        <Label basic color='red'>
          发送失败
        </Label>
      );
    case 4:
      return (
        <Label basic color='orange'>
          已在队列
        </Label>
      );
    default:
      return (
        <Label basic color='grey'>
          未知状态
        </Label>
      );
  }
}

const MessagesTable = () => {
  const list = usePagedList('message');
  const { refresh, params, setRows } = list;
  const [busy, setLoading] = useState(false);
  const loading = busy || list.loading;
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [autoRefreshSeconds, setAutoRefreshSeconds] = useState(10);
  const currentParams = useRef(params);
  currentParams.current = params;
  const [message, setMessage] = useState({
    title: '消息标题',
    description: '消息描述',
    content: '消息内容',
    link: '',
  }); // Message to be viewed
  const [viewModalOpen, setViewModalOpen] = useState(false);

  const checkPermission = async () => {
    // Check global permission
    let res = await API.get('/api/status');
    const { success, data } = res.data;
    if (success) {
      if (data.message_persistence) {
        return;
      }
    }
    // Check user permission
    {
      let res = await API.get('/api/user/self');
      const { success, message, data } = res.data;
      if (success) {
        if (data.save_message_to_database !== 1) {
          showWarning('您没有消息持久化的权限，消息未保存，请联系管理员。');
        }
      } else {
        showError(message);
      }
    }
  };

  useEffect(() => {
    checkPermission().catch(showError);
    const stream = new EventSource('/api/message/stream');
    let timer;
    stream.onmessage = (e) => {
      const item = JSON.parse(e.data);
      const { p, page_size, keyword, sort, order } = currentParams.current;
      if (item.id) {
        // Re-query the current page so new messages respect filters and sorting.
        if (!timer) {
          timer = setTimeout(() => {
            timer = undefined;
            refresh();
          }, 400);
        }
      } else if (!p && !keyword && sort === 'id' && order === 'desc') {
        // Non-persistent messages exist only in the event stream.
        setRows((prev) => [item, ...prev].slice(0, page_size));
      }
    };
    stream.onopen = () =>
      showInfo('服务器消息推送流已连接，您将实时收到新消息');
    stream.onerror = () => showError('服务端消息推送流连接出错！即将重试...');
    return () => {
      clearTimeout(timer);
      stream.close();
    };
  }, [refresh, setRows]);

  const viewMessage = async (id) => {
    setLoading(true);
    const res = await API.get(`/api/message/${id}`);
    const { success, message, data } = res.data;
    if (success) {
      setMessage(data);
      setViewModalOpen(true);
    } else {
      showError(message);
    }
    setLoading(false);
  };

  const resendMessage = async (id) => {
    setLoading(true);
    const res = await API.post(`/api/message/resend/${id}`);
    const { success, message } = res.data;
    if (success) {
      showSuccess('消息已重新发送！');
    } else {
      showError(message);
    }
    setLoading(false);
  };

  const deleteMessage = async (id) => {
    setLoading(true);
    const res = await API.delete(`/api/message/${id}`);
    const { success, message } = res.data;
    if (success) {
      showSuccess('操作成功完成！');
      refresh();
    } else {
      showError(message);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      setAutoRefreshSeconds((seconds) => (seconds > 1 ? seconds - 1 : 10));
    }, 1000);
    const reload = setInterval(refresh, 10000);
    return () => {
      clearInterval(timer);
      clearInterval(reload);
    };
  }, [autoRefresh, refresh]);

  return (
    <>
      <ListToolbar list={list} placeholder='搜索 ID、标题、描述、正文或通道' />
      <Table basic sortable className='resource-table'>
        <ListHeader
          list={list}
          columns={{
            id: '消息 ID',
            title: '标题',
            channel: '通道',
            timestamp: '发送时间',
            status: '状态',
          }}
        />
        <Table.Body>
          {list.rows.map((message) => {
            return (
              <Table.Row key={message.id}>
                <Table.Cell>{'#' + message.id}</Table.Cell>
                <Table.Cell>
                  {message.title ? message.title : '无标题'}
                </Table.Cell>
                <Table.Cell>
                  <Label>{message.channel}</Label>
                </Table.Cell>
                <Table.Cell>{renderTimestamp(message.timestamp)}</Table.Cell>
                <Table.Cell>{renderStatus(message.status)}</Table.Cell>
                <Table.Cell>
                  <div>
                    <Button
                      size={'small'}
                      positive
                      loading={loading}
                      onClick={() => {
                        viewMessage(message.id).then();
                      }}
                    >
                      查看
                    </Button>
                    <Button
                      size={'small'}
                      primary
                      loading={loading}
                      as={Link}
                      to={'/editor/' + message.id}
                    >
                      编辑
                    </Button>
                    <Button
                      size={'small'}
                      color={'yellow'}
                      loading={loading}
                      onClick={() => {
                        resendMessage(message.id).then();
                      }}
                    >
                      重发
                    </Button>

                    <Popup
                      trigger={
                        <Button size='small' negative>
                          删除
                        </Button>
                      }
                      on='click'
                      flowing
                      hoverable
                    >
                      <Button
                        size={'small'}
                        negative
                        loading={loading}
                        onClick={() => {
                          deleteMessage(message.id).then();
                        }}
                      >
                        删除消息 #{message.id}
                      </Button>
                    </Popup>
                  </div>
                </Table.Cell>
              </Table.Row>
            );
          })}
        </Table.Body>

        <Table.Footer>
          <Table.Row>
            <Table.HeaderCell colSpan='6'>
              <Button
                size='small'
                loading={loading}
                onClick={() => {
                  refresh();
                }}
              >
                手动刷新
              </Button>
              <Button
                size='small'
                loading={loading}
                onClick={() => {
                  setAutoRefresh(!autoRefresh);
                  setAutoRefreshSeconds(10);
                }}
              >
                {autoRefresh
                  ? `自动刷新中（${autoRefreshSeconds} 秒后刷新）`
                  : '自动刷新'}
              </Button>
              <ListPages list={list} />
            </Table.HeaderCell>
          </Table.Row>
        </Table.Footer>
      </Table>
      <Modal size='tiny' open={viewModalOpen}>
        <Modal.Header>{message.title ? message.title : '无标题'}</Modal.Header>
        <Modal.Content>
          {message.description ? (
            <p className={'quote'}>{message.description}</p>
          ) : (
            ''
          )}
          {message.content ? (
            <div
              dangerouslySetInnerHTML={{
                __html: marked.parse(message.content),
              }}
            ></div>
          ) : (
            ''
          )}
        </Modal.Content>
        <Modal.Actions>
          <Button
            onClick={() => {
              if (message.URL) {
                openPage(message.URL);
              } else {
                openPage(`/message/${message.link}`);
              }
            }}
          >
            访问链接
          </Button>
          <Button
            onClick={() => {
              setViewModalOpen(false);
            }}
          >
            关闭
          </Button>
        </Modal.Actions>
      </Modal>
    </>
  );
};

export default MessagesTable;
