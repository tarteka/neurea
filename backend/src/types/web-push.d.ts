// web-push 4 no trae tipos y los de DefinitelyTyped son de la 3: solo lo que se usa.
declare module 'web-push' {
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string };
  export function generateRequestDetails(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options: {
      TTL: number;
      contentEncoding?: 'aes128gcm' | 'aesgcm';
      vapidDetails: { subject: string; publicKey: string; privateKey: string };
    },
  ): { headers: Record<string, string | number>; body: Buffer | null };
}
