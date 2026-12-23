/* Relay server list and the plain-language report shown when a join fails. */

export interface TurnSettings {
  username?: string;
  credential?: string;
  /** Comma separated; only needed if the provider's addresses differ from the default. */
  urls?: string;
}

const STUN = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
  'stun:stun.cloudflare.com:3478',
];

const METERED_URLS = [
  'turn:standard.relay.metered.ca:80',
  'turn:standard.relay.metered.ca:80?transport=tcp',
  'turn:standard.relay.metered.ca:443',
  'turns:standard.relay.metered.ca:443?transport=tcp',
];

const OPEN_RELAY = {
  urls: [
    'turn:openrelay.metered.ca:80',
    'turn:openrelay.metered.ca:443',
    'turn:openrelay.metered.ca:80?transport=tcp',
    'turn:openrelay.metered.ca:443?transport=tcp',
    'turns:openrelay.metered.ca:443?transport=tcp',
  ],
  username: 'openrelayproject',
  credential: 'openrelayproject',
};

const PEERJS_RELAY = {
  urls: [
    'turn:eu-0.turn.peerjs.com:3478',
    'turn:us-0.turn.peerjs.com:3478',
    'turn:eu-0.turn.peerjs.com:3478?transport=tcp',
    'turn:us-0.turn.peerjs.com:3478?transport=tcp',
  ],
  username: 'peerjs',
  credential: 'peerjsp',
};

export function hasOwnRelay(turn: TurnSettings): boolean {
  return Boolean(turn.username?.trim() && turn.credential?.trim());
}

/** Your own relay login, when set, replaces the shared public one. */
export function buildIceServers(turn: TurnSettings): RTCIceServer[] {
  if (!hasOwnRelay(turn)) {
    return [{ urls: [...STUN, 'stun:openrelay.metered.ca:80'] }, OPEN_RELAY, PEERJS_RELAY];
  }
  const custom = (turn.urls ?? '').split(',').map((u) => u.trim()).filter(Boolean);
  return [
    { urls: STUN },
    {
      urls: custom.length ? custom : METERED_URLS,
      username: turn.username!.trim(),
      credential: turn.credential!.trim(),
    },
    PEERJS_RELAY,
  ];
}

export function hasRelayCandidate(sdp: string | undefined): boolean {
  return / typ relay\b/.test(sdp ?? '');
}

export interface JoinFacts {
  hostSeen: boolean;
  hostReplied: boolean;
  myRelay: boolean;
  hostRelay: boolean;
  ownRelay: boolean;
}

export function joinReport(f: JoinFacts): string[] {
  const yes = (v: boolean) => (v ? 'yes' : 'no');
  const lines = [
    `Found the host's room: ${yes(f.hostSeen || f.hostReplied)}`,
    `Host replied: ${yes(f.hostReplied)}`,
    `Your relay route: ${yes(f.myRelay)}`,
  ];
  if (f.hostReplied) lines.push(`Host's relay route: ${yes(f.hostRelay)}`);
  lines.push(`Relay login: ${f.ownRelay ? 'your own' : 'shared public one'}`);
  if (f.hostReplied) {
    lines.push(
      f.myRelay || f.hostRelay
        ? 'Stuck at: opening the link between the two computers'
        : 'Stuck at: no direct link, and neither side reached a relay',
    );
  } else {
    lines.push(f.hostSeen ? "Stuck at: waiting for the host's reply" : 'Stuck at: finding the room');
  }
  return lines;
}
