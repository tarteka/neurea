import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { errorMessage } from '../../shared/api/client';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { PostList } from '../posts/PostList';
import { usePosts } from '../posts/usePosts';
import { AccountCard } from './AccountCard';
import { type Account, getAccount } from './api';

export function AccountPage() {
  useDocumentTitle('Cuenta');
  const { id = '' } = useParams();
  return <Profile key={id} id={id} />;
}

function Profile({ id }: { id: string }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [error, setError] = useState('');
  const posts = usePosts(`/accounts/${encodeURIComponent(id)}/posts`);
  const pending = account?.following === 'pending';

  useEffect(() => {
    const controller = new AbortController();
    const load = () =>
      getAccount(id, controller.signal).then(setAccount, (cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      });
    void load();
    // La respuesta a un seguimiento suele llegar en unos segundos.
    const timer = pending ? setTimeout(() => void load(), 3000) : undefined;
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [id, pending]);

  if (error) return <ErrorMessage message={error} />;
  if (!account) return <Loading />;
  return (
    <>
      <AccountCard account={account} onChange={setAccount} full />
      {!account.blocked && (
        <>
          <h2>Publicaciones recibidas</h2>
          <p className="muted">Solo aparecen las que llegan mientras la sigues.</p>
          <PostList {...posts} />
        </>
      )}
    </>
  );
}
