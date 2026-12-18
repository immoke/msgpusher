import React from 'react';
import { Button, Label, Popup, Table } from 'semantic-ui-react';
import { Link } from 'react-router-dom';
import { API, copy, showError, showSuccess, showWarning } from '../helpers';

import { usePagedList, ListToolbar, ListHeader, ListPages } from './PagedList';
import { renderTimestamp } from '../helpers/render';

const WebhooksTable = () => {
  const list = usePagedList('webhook');
  const { loading } = list;

  const manageWebhook = async (id, action) => {
    let data = { id };
    let res;
    switch (action) {
      case 'delete':
        res = await API.delete(`/api/webhook/${id}`);
        break;
      case 'enable':
        data.status = 1;
        res = await API.put('/api/webhook/?status_only=true', data);
        break;
      case 'disable':
        data.status = 2;
        res = await API.put('/api/webhook/?status_only=true', data);
        break;
      default:
        return;
    }
    const { success, message } = res.data;
    if (success) {
      showSuccess('操作成功完成！');
      list.refresh();
    } else {
      showError(message);
    }
  };

  const renderStatus = (status) => {
    switch (status) {
      case 1:
        return <Label basic>已启用</Label>;
      case 2:
        return (
          <Label basic color='red'>
            已禁用
          </Label>
        );
      default:
        return (
          <Label basic color='grey'>
            未知状态
          </Label>
        );
    }
  };

  return (
    <>
      <ListToolbar
        list={list}
        placeholder='搜索 ID、接口名称、备注、链接或通道'
      />
      <Table basic sortable className='resource-table'>
        <ListHeader
          list={list}
          columns={{
            id: 'ID',
            name: '名称',
            description: '备注',
            status: '状态',
            channel: '通道',
            created_time: '创建时间',
            last_sent_time: '上次发送时间',
          }}
        />
        <Table.Body>
          {list.rows.map((webhook) => {
            const webhookUrl = `${window.location.origin}/webhook/${webhook.link}`;
            return (
              <Table.Row key={webhook.id}>
                <Table.Cell>{webhook.id}</Table.Cell>
                <Table.Cell>{webhook.name}</Table.Cell>
                <Table.Cell className='list-note'>
                  {webhook.description || '无备注信息'}
                </Table.Cell>
                <Table.Cell>{renderStatus(webhook.status)}</Table.Cell>
                <Table.Cell>
                  <Label>
                    {webhook.channel ? webhook.channel : '默认通道'}
                  </Label>
                </Table.Cell>
                <Table.Cell>{renderTimestamp(webhook.created_time)}</Table.Cell>
                <Table.Cell>
                  {webhook.last_sent_time
                    ? renderTimestamp(webhook.last_sent_time)
                    : '暂无记录'}
                </Table.Cell>
                <Table.Cell>
                  <div>
                    <Popup
                      content={webhookUrl}
                      hoverable
                      trigger={
                        <Button
                          size={'small'}
                          positive
                          onClick={async () => {
                            if (await copy(webhookUrl)) {
                              showSuccess('已复制到剪贴板！');
                            } else {
                              showWarning('无法复制到剪贴板！');
                            }
                          }}
                        >
                          复制 Webhook 链接
                        </Button>
                      }
                    />
                    <Button
                      size={'small'}
                      color={'yellow'}
                      onClick={() => {
                        manageWebhook(
                          webhook.id,
                          webhook.status === 1 ? 'disable' : 'enable'
                        ).then();
                      }}
                    >
                      {webhook.status === 1 ? '禁用' : '启用'}
                    </Button>
                    <Button
                      size={'small'}
                      primary
                      as={Link}
                      to={'/webhook/edit/' + webhook.id}
                    >
                      编辑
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
                        onClick={() => {
                          manageWebhook(webhook.id, 'delete').then();
                        }}
                      >
                        删除 {webhook.name}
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
            <Table.HeaderCell colSpan='8'>
              <Button
                size='small'
                as={Link}
                to='/webhook/add'
                loading={loading}
              >
                添加新的接口
              </Button>
              <ListPages list={list} />
            </Table.HeaderCell>
          </Table.Row>
        </Table.Footer>
      </Table>
    </>
  );
};

export default WebhooksTable;
