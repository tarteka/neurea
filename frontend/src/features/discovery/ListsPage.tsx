import { BotTag } from '../../shared/components/BotTag';
import { Emojified } from '../../shared/emoji/Emojified';
import { type SubmitEvent, useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { Empty, ErrorMessage, Loading } from '../../shared/components/Status';
import { Tabs } from '../../shared/components/Tabs';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { type Account, listConnections } from '../accounts/api';
import { PostList } from '../posts/PostList';
import { usePosts } from '../posts/usePosts';
import { createList, deleteList, getList, getLists, setMember } from './api';
import { useLoad } from './useLoad';
import { t } from '../../shared/i18n';

export function ListsPage() {
  useDocumentTitle(t('nav.lists'));
  const { data, setData, error, setError } = useLoad(getLists);
  const [title, setTitle] = useState('');

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setError('');
    try {
      const created = await createList(title);
      setData((current) => ({ items: [...(current?.items ?? []), created] }));
      setTitle('');
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  return (
    <>
      <h1>{t('nav.lists')}</h1>
      <form className="card stack" onSubmit={submit}>
        <label>
          {t('lists.newName')}
          <input
            value={title}
            maxLength={50}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <button className="primary" type="submit" disabled={!title.trim()}>
          {t('nav.createList')}
        </button>
      </form>
      {error && <ErrorMessage message={error} />}
      {!data && !error && <Loading />}
      {data?.items.length === 0 && <Empty icon="list">{t('lists.none')}</Empty>}
      <ul>
        {data?.items.map((list) => (
          <li key={list.id}>
            <Link to={`/listas/${list.id}`}>{list.title}</Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function ListPage() {
  const { id = '' } = useParams();
  return <OneList key={id} id={id} />;
}

function OneList({ id }: { id: string }) {
  const navigate = useNavigate();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [list, following] = await Promise.all([
        getList(id, signal),
        listConnections('following', signal),
      ]);
      return { list, following: following.items };
    },
    [id],
  );
  const { data, error } = useLoad(load);
  useDocumentTitle(data?.list.title ?? t('lists.one'));
  // Al cambiar los miembros se vuelve a pedir la lista de publicaciones.
  const [version, setVersion] = useState(0);

  if (!data) return error ? <ErrorMessage message={error} /> : <Loading />;
  return (
    <>
      <h1>{data.list.title}</h1>
      <Tabs
        label={t('lists.one')}
        tabs={[
          {
            id: 'publicaciones',
            label: t('search.posts'),
            icon: 'edit',
            content: <ListPosts key={version} id={id} />,
          },
          {
            id: 'miembros',
            label: t('lists.members'),
            icon: 'users',
            content: (
              <Members
                id={id}
                initial={data.list.members.map((member) => member.id)}
                following={data.following}
                onChange={() => setVersion((value) => value + 1)}
              />
            ),
          },
        ]}
      />
      <ConfirmButton
        label={t('lists.delete')}
        question={t('lists.deleteQuestion')}
        onConfirm={async () => {
          await deleteList(id);
          await navigate('/listas');
        }}
      />
    </>
  );
}

function ListPosts({ id }: { id: string }) {
  const posts = usePosts(`/lists/${id}/posts`);
  return <PostList {...posts} />;
}

interface MembersProps {
  id: string;
  initial: string[];
  following: Account[];
  onChange(): void;
}

function Members({ id, initial, following, onChange }: MembersProps) {
  const [members, setMembers] = useState(() => new Set(initial));
  const [error, setError] = useState('');

  async function toggle(accountId: string, member: boolean) {
    setError('');
    try {
      await setMember(id, accountId, member);
      setMembers((current) => {
        const next = new Set(current);
        if (member) next.add(accountId);
        else next.delete(accountId);
        return next;
      });
      onChange();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  return (
    <fieldset className="card stack">
      <legend>{t('lists.accounts')}</legend>
      {following.length === 0 && <p className="muted">{t('lists.nobody')}</p>}
      {following.map((account) => (
        <label key={account.id} className="choice">
          <input
            type="checkbox"
            role="switch"
            className="switch"
            checked={members.has(account.id)}
            onChange={(event) => void toggle(account.id, event.target.checked)}
          />
          <Emojified
            text={account.displayName || account.handle}
            emojis={account.emojis ?? []}
          />{' '}
          <span className="muted">@{account.handle}</span> <BotTag bot={account.bot} />
        </label>
      ))}
      {error && <ErrorMessage message={error} />}
    </fieldset>
  );
}
