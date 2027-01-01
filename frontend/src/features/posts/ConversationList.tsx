import { useState } from 'react';
import { Avatar } from '../../shared/components/Avatar';
import { Icon } from '../../shared/components/Icon';
import { Emojified } from '../../shared/emoji/Emojified';
import { formatAge } from '../../shared/format';
import { t } from '../../shared/i18n';
import { type Entry, isRemote } from './api';
import { type Conversation, conversations } from './conversations';
import { PostCard } from './PostCard';
import { RemotePostCard } from './RemotePostCard';

/** Las que están abiertas, para encontrarlas igual al volver. */
const opened = new Set<string>();

/** El principio del último mensaje, sin descubrir lo que va tras un aviso. */
function preview(entry: Entry): string {
  if (entry.contentWarning) return entry.contentWarning;
  if (isRemote(entry) && entry.filtered) {
    return t('filters.matched', { phrase: entry.filtered.phrase });
  }
  const text = new DOMParser().parseFromString(entry.contentHtml, 'text/html').body
    .textContent;
  return text.trim() || t('messages.attachment');
}

interface ConversationListProps {
  items: Entry[];
  onDeleted(id: string): void;
}

export function ConversationList({ items, onDeleted }: ConversationListProps) {
  return conversations(items).map((conversation) => (
    <ConversationCard
      key={conversation.key}
      conversation={conversation}
      onDeleted={onDeleted}
    />
  ));
}

function ConversationCard(props: {
  conversation: Conversation;
  onDeleted(id: string): void;
}) {
  const { key, people, messages, last } = props.conversation;
  const [open, setOpen] = useState(() => opened.has(key));
  const first = people[0];
  const firstName = first?.account?.displayName || first?.handle || '';

  function toggle() {
    if (open) opened.delete(key);
    else opened.add(key);
    setOpen(!open);
  }

  return (
    <section className={open ? 'conversation open' : 'conversation'}>
      <button type="button" aria-expanded={open} onClick={toggle}>
        <Avatar url={first?.account?.avatarUrl ?? null} name={firstName} />
        <span className="conversation-text">
          <span className="conversation-people">
            {people.length === 0 && t('messages.onlyYou')}
            {people.map(({ handle, account }, i) => (
              <strong key={handle}>
                {i > 0 && ', '}
                <Emojified
                  text={account?.displayName || handle}
                  emojis={account?.emojis ?? []}
                />
              </strong>
            ))}
          </span>
          <span className="muted conversation-preview">
            {!isRemote(last) && `${t('messages.you')}: `}
            {preview(last)}
          </span>
        </span>
        <span className="muted conversation-meta">
          {formatAge(last.createdAt)}
          <span>{t('messages.count', { count: messages.length })}</span>
        </span>
        <Icon name="down" />
      </button>
      {open && (
        <div className="conversation-messages">
          {messages.map((post) =>
            isRemote(post) ? (
              <RemotePostCard key={post.id} post={post} />
            ) : (
              <PostCard key={post.id} post={post} onDeleted={props.onDeleted} />
            ),
          )}
        </div>
      )}
    </section>
  );
}
