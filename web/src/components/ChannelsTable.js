import React, { useEffect, useState } from 'react';
import { Button, Label, Popup, Table } from 'semantic-ui-react';
import { loadUser } from '../helpers/loader';
import { Link } from 'react-router-dom';
import { API, showError, showSuccess, testChannel } from '../helpers';

import { usePagedList, ListToolbar, ListHeader, ListPages } from './PagedList';
import { renderChannel, renderTimestamp } from '../helpers/render';

const ChannelsTable = () => {
  const list = usePagedList('channel');
  const { loading } = list;
  const [user, setUser] = useState({ username: '', token: '' });

  useEffect(() => {
    loadUser()
      .then((data) => {
        if (data) setUser(data);
      })
      .catch(showError);
  }, []);

  const manageChannel = async (id, action) => {
    let data = { id };
    let res;
    switch (action) {
      case 'delete':
        res = await API.delete(`/api/channel/${id}`);
        break;
      case 'enable':
        data.status = 1;
        res = await API.put('/api/channel/?status_only=true', data);
        break;
      case 'disable':
        data.status = 2;
        res = await API.put('/api/channel/?status_only=true', data);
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
        placeholder='搜索 ID、通道名称、备注或类型代码'
      />
      <Table basic sortable className='resource-table'>
        <ListHeader
          list={list}
          columns={{
            id: 'ID',
            name: '名称',
            description: '备注',
            type: '类型',
            status: '状态',
            created_time: '创建时间',
          }}
        />
        <Table.Body>
          {list.rows.map((channel) => {
            return (
              <Table.Row key={channel.id}>
                <Table.Cell>{channel.id}</Table.Cell>
                <Table.Cell>{channel.name}</Table.Cell>
                <Table.Cell className='list-note'>
                  {channel.description ? channel.description : '无备注信息'}
                </Table.Cell>
                <Table.Cell>{renderChannel(channel.type)}</Table.Cell>
                <Table.Cell>{renderStatus(channel.status)}</Table.Cell>
                <Table.Cell>{renderTimestamp(channel.created_time)}</Table.Cell>
                <Table.Cell>
                  <div>
                    <Button
                      positive
                      size={'small'}
                      onClick={() => {
                        testChannel(
                          user.username,
                          user.token,
                          channel.name
                        ).then();
                      }}
                    >
                      测试
                    </Button>
                    <Button
                      size={'small'}
                      color={'yellow'}
                      onClick={() => {
                        manageChannel(
                          channel.id,
                          channel.status === 1 ? 'disable' : 'enable'
                        ).then();
                      }}
                    >
                      {channel.status === 1 ? '禁用' : '启用'}
                    </Button>
                    <Button
                      size={'small'}
                      primary
                      as={Link}
                      to={'/channel/edit/' + channel.id}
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
                          manageChannel(channel.id, 'delete').then();
                        }}
                      >
                        删除通道 {channel.name}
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
            <Table.HeaderCell colSpan='7'>
              <Button
                size='small'
                as={Link}
                to='/channel/add'
                loading={loading}
              >
                添加新的通道
              </Button>
              <ListPages list={list} />
            </Table.HeaderCell>
          </Table.Row>
        </Table.Footer>
      </Table>
    </>
  );
};

export default ChannelsTable;
