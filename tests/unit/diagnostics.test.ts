import { describe, expect, it } from 'vitest';
import { buildIceServers, hasRelayCandidate, joinReport } from '../../src/net/diagnostics';

const urls = (servers: RTCIceServer[]) => servers.flatMap((s) => s.urls);

describe('relay servers', () => {
  it('uses the shared relay until a login is set', () => {
    expect(urls(buildIceServers({}))).toContain('turn:openrelay.metered.ca:443?transport=tcp');
    expect(urls(buildIceServers({ username: 'a' }))).toContain('turn:openrelay.metered.ca:80');
  });

  it('replaces the shared relay with your own', () => {
    const own = urls(buildIceServers({ username: 'u', credential: 'p' }));
    expect(own).toContain('turn:standard.relay.metered.ca:443');
    expect(own.join()).not.toContain('openrelay');
  });

  it('accepts other relay addresses', () => {
    const own = urls(buildIceServers({ username: 'u', credential: 'p', urls: 'turn:x:80, turn:y:443' }));
    expect(own).toEqual(expect.arrayContaining(['turn:x:80', 'turn:y:443']));
  });
});

describe('join report', () => {
  it('spots relay routes in a connection description', () => {
    expect(hasRelayCandidate('a=candidate:1 1 udp 1 1.2.3.4 5 typ relay raddr 0.0.0.0')).toBe(true);
    expect(hasRelayCandidate('a=candidate:1 1 udp 1 1.2.3.4 5 typ srflx')).toBe(false);
  });

  it('names the step that stalled', () => {
    const base = { hostSeen: true, hostReplied: true, myRelay: false, hostRelay: false, ownRelay: false };
    expect(joinReport(base).at(-1)).toContain('neither side reached a relay');
    expect(joinReport({ ...base, hostReplied: false }).at(-1)).toContain("host's reply");
  });
});
