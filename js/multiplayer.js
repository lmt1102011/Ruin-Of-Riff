(() => {
  const pendingRequests = new Map();
  const remotePlayers = new Map();
  const incomingInvitations = new Map();
  const pendingInvitations = new Map();
  const pendingInvitationByPeer = new Map();
  const hostConnections = new Map();
  const boundConnections = new WeakSet();
  const closedConnections = new WeakSet();
  const REMOTE_INTERPOLATION_MS = 100;
  const NAME_PATTERN = /^[\p{L}\p{N}_ -]{2,16}$/u;
  const PEER_OPTIONS = {
    host: '0.peerjs.com',
    port: 443,
    path: '/',
    secure: true,
    debug: 1,
    config: {
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      sdpSemantics: 'unified-plan',
    },
  };
  let peer = null;
  let playerId = null;
  let playerName = '';
  let profile = { hero: 'swordsman', palette: {} };
  let room = null;
  function normalizeHero(hero) {
    return hero === 'archer' || hero === 'mage' || hero === 'axeman' ? hero : 'swordsman';
  }
  let guestConnection = null;
  let requestSequence = 0;
  let lastStateSent = 0;
  let lastWorldSent = 0;
  let roomTransferInProgress = false;
  let latestWorldState = null;
  let pendingHostMigration = null;

  function emit(detail) {
    window.dispatchEvent(new CustomEvent('multiplayer:event', { detail }));
  }

  function makeError(message, code) {
    return Object.assign(new Error(message), { code });
  }

  function peerIdForName(name) {
    const normalized = name.normalize('NFKC').trim().toLowerCase();
    let hash = 0xcbf29ce484222325n;
    for (const character of normalized) {
      hash ^= BigInt(character.codePointAt(0));
      hash = BigInt.asUintN(64, hash * 0x100000001b3n);
    }
    const slug = normalized.normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 18) || 'player';
    return `sw-${hash.toString(36)}-${slug}`;
  }

  function interpolatePlayer(entry, now = performance.now()) {
    const progress = Math.min(1, Math.max(0, (now - entry.startedAt) / REMOTE_INTERPOLATION_MS));
    const blend = progress * progress * (3 - 2 * progress);
    const fromArrows = Array.isArray(entry.from.arrows) ? entry.from.arrows : [];
    const arrows = Array.isArray(entry.target.arrows)
      ? entry.target.arrows.map(target => {
        const from = fromArrows.find(arrow => arrow.id === target.id);
        return from ? {
          ...target,
          x: from.x + (target.x - from.x) * blend,
          y: from.y + (target.y - from.y) * blend,
        } : target;
      })
      : [];
    return {
      ...entry.target,
      x: entry.from.x + (entry.target.x - entry.from.x) * blend,
      y: entry.from.y + (entry.target.y - entry.from.y) * blend,
      arrows,
    };
  }

  function updateRemotePlayer(state) {
    if (!state || !state.id || state.id === playerId ||
        !Number.isFinite(state.x) || !Number.isFinite(state.y)) return;
    const arrows = Array.isArray(state.arrows)
      ? state.arrows.filter(arrow => arrow && Number.isSafeInteger(arrow.id) &&
          Number.isFinite(arrow.x) && Number.isFinite(arrow.y) && Number.isFinite(arrow.angle))
        .slice(0, 16)
        .map(arrow => ({
          id: arrow.id,
          x: arrow.x,
          y: arrow.y,
          angle: arrow.angle,
          kind: arrow.kind === 'mage' ? 'mage' : 'arrow',
          age: Number.isFinite(arrow.age) ? Math.max(0, Math.min(10, arrow.age)) : 0,
        }))
      : [];
    const target = {
      ...state,
      hero: normalizeHero(state.hero),
      arrows,
      health: Number.isFinite(state.health) ? Math.max(0, Math.min(100, state.health)) : 100,
      maxHealth: 100,
    };
    const now = performance.now();
    const previous = remotePlayers.get(state.id);
    const current = previous ? interpolatePlayer(previous, now) : target;
    remotePlayers.set(state.id, {
      from: { x: current.x, y: current.y, arrows: current.arrows || [] },
      target,
      startedAt: now,
    });
  }

  function snapshot(source = room) {
    if (!source) return null;
    return {
      ...source,
      players: source.players.map(member => ({
        ...member,
        palette: { ...member.palette },
        state: member.state ? { ...member.state } : null,
      })),
      invitedPlayers: source.invitedPlayers.map(invitation => ({ ...invitation })),
    };
  }

  function sendData(connection, message) {
    if (!connection || !connection.open) throw new Error('Kết nối WebRTC đã đóng.');
    connection.send(message);
  }

  function rejectPendingRequests(error) {
    for (const request of pendingRequests.values()) {
      clearTimeout(request.timer);
      request.reject(error);
    }
    pendingRequests.clear();
  }

  function sendRequest(connection, type, payload = {}) {
    if (!connection || !connection.open) {
      return Promise.reject(new Error('Kết nối WebRTC chưa sẵn sàng.'));
    }
    const requestId = `${playerId}:${++requestSequence}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingRequests.delete(requestId);
        reject(new Error('Người chơi không phản hồi. Hãy thử lại.'));
      }, 12000);
      pendingRequests.set(requestId, { resolve, reject, timer });
      try {
        sendData(connection, { type, ...payload, requestId });
      } catch (error) {
        clearTimeout(timer);
        pendingRequests.delete(requestId);
        reject(error);
      }
    });
  }

  function peerError(error) {
    if (error.type === 'unavailable-id') {
      return makeError('Tên này đang được dùng ở một kết nối khác.', 'name_taken');
    }
    if (error.type === 'peer-unavailable') {
      return makeError('Không tìm thấy người chơi đang trực tuyến với tên đó.', 'player_not_found');
    }
    if (error.type === 'browser-incompatible') {
      return new Error('Trình duyệt này không hỗ trợ kết nối WebRTC.');
    }
    if (error.type === 'network' || error.type === 'server-error') {
      return new Error('Không kết nối được dịch vụ miễn phí để thiết lập WebRTC. Kiểm tra Internet rồi thử lại.');
    }
    return new Error(error.message || 'Kết nối WebRTC thất bại.');
  }

  function waitForConnection(connection, timeoutMs = 15000) {
    if (connection.open) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('Kết nối WebRTC quá thời gian chờ. Mạng có thể chặn kết nối P2P.'));
      }, timeoutMs);
      const cleanup = () => {
        clearTimeout(timer);
        connection.off('open', onOpen);
        connection.off('error', onError);
        connection.off('close', onClose);
      };
      const onOpen = () => {
        cleanup();
        resolve();
      };
      const onError = error => {
        cleanup();
        reject(peerError(error));
      };
      const onClose = () => {
        cleanup();
        reject(new Error('Kết nối WebRTC đã bị đóng.'));
      };
      connection.on('open', onOpen);
      connection.on('error', onError);
      connection.on('close', onClose);
    });
  }

  function syncRoom(data) {
    if (!data || !Array.isArray(data.players) || !Array.isArray(data.invitedPlayers)) return;
    room = snapshot(data);
    const members = new Set(room.players.map(member => member.id));
    for (const id of remotePlayers.keys()) {
      if (!members.has(id)) remotePlayers.delete(id);
    }
    for (const member of room.players) {
      if (member.id !== playerId && member.state) updateRemotePlayer(member.state);
    }
  }

  function notifyRoom(type = 'room-update', excludedConnection = null) {
    if (!room || room.ownerId !== playerId) return;
    const data = { type, room: snapshot() };
    emit(data);
    for (const connection of hostConnections.values()) {
      if (connection !== excludedConnection && connection.open) sendData(connection, data);
    }
  }

  function publishHostRoom(excludedConnection = null) {
    notifyRoom('room-update', excludedConnection);
  }

  function removeInvitation(invitationId, publish = true) {
    const invitation = pendingInvitations.get(invitationId);
    if (!invitation) return;
    pendingInvitations.delete(invitationId);
    pendingInvitationByPeer.delete(invitation.peerId);
    if (room) {
      room.invitedPlayers = room.invitedPlayers.filter(item => item.id !== invitation.peerId);
      if (publish) publishHostRoom();
    }
  }

  function sendResponse(connection, type, requestId, payload = {}) {
    if (requestId && connection.open) sendData(connection, { type, ...payload, requestId });
  }

  function addHostMember(connection, member, requestId, invitationId = null) {
    if (!room || room.ownerId !== playerId) {
      sendResponse(connection, 'error', requestId, {
        code: 'room_not_found',
        message: 'Chủ phòng không còn ở trong sảnh.',
      });
      return;
    }
    const name = typeof member.name === 'string' ? member.name.normalize('NFKC').trim() : '';
    if (!NAME_PATTERN.test(name) || peerIdForName(name) !== connection.peer) {
      sendResponse(connection, 'error', requestId, {
        code: 'invalid_name',
        message: 'Tên người chơi không hợp lệ.',
      });
      return;
    }
    const existingMember = room.players.find(existing => existing.id === connection.peer);
    if (existingMember) {
      existingMember.name = name;
      existingMember.hero = normalizeHero(member.hero);
      existingMember.palette = member.palette && typeof member.palette === 'object'
        ? { ...member.palette } : {};
      hostConnections.set(connection.peer, connection);
      publishHostRoom(connection);
      sendResponse(connection, 'room-joined', requestId, { room: snapshot() });
      if (room.started) sendData(connection, { type: 'game-start', room: snapshot() });
      return;
    }
    const pendingPeerInvite = pendingInvitationByPeer.get(connection.peer);
    const pendingInvite = invitationId || pendingPeerInvite;
    const reservedInvites = room.invitedPlayers.length - (pendingInvite ? 1 : 0);
    if (room.players.length + reservedInvites >= 4) {
      sendResponse(connection, 'error', requestId, {
        code: 'room_full',
        message: 'Phòng đã đủ 4 người chơi.',
      });
      return;
    }
    if (pendingInvite) removeInvitation(pendingInvite, false);
    else {
      const invitation = pendingInvitationByPeer.get(connection.peer);
      if (invitation) removeInvitation(invitation, false);
    }
    const player = {
      id: connection.peer,
      name,
      hero: normalizeHero(member.hero),
      palette: member.palette && typeof member.palette === 'object' ? { ...member.palette } : {},
      state: null,
    };
    room.players.push(player);
    hostConnections.set(connection.peer, connection);
    publishHostRoom(connection);
    sendResponse(connection, 'room-joined', requestId, { room: snapshot() });
    if (room.started) sendData(connection, { type: 'game-start', room: snapshot() });
  }

  async function createInvitation(name) {
    if (!room || room.ownerId !== playerId) throw makeError('Bạn không phải chủ phòng.', 'not_room_owner');
    const cleanName = typeof name === 'string' ? name.normalize('NFKC').trim() : '';
    if (!NAME_PATTERN.test(cleanName)) {
      throw makeError('Tên cần dài 2–16 ký tự.', 'invalid_name');
    }
    const targetId = peerIdForName(cleanName);
    if (targetId === playerId) throw makeError('Bạn không thể tự mời mình.', 'self_invite');
    if (room.players.some(member => member.id === targetId)) {
      throw makeError('Người chơi này đã ở trong phòng.', 'already_in_room');
    }
    if (pendingInvitationByPeer.has(targetId)) {
      throw makeError('Lời mời đến người chơi này đang chờ phản hồi.', 'invite_pending');
    }
    if (room.players.length + room.invitedPlayers.length >= 4) {
      throw makeError('Phòng đã đủ chỗ, kể cả lời mời đang chờ.', 'room_full');
    }

    const invitationId = crypto.randomUUID();
    const invitation = {
      id: invitationId,
      peerId: targetId,
      name: cleanName,
      sent: false,
      connection: null,
    };
    pendingInvitations.set(invitationId, invitation);
    pendingInvitationByPeer.set(targetId, invitationId);
    room.invitedPlayers.push({ id: targetId, name: cleanName });
    publishHostRoom();

    const connection = peer.connect(targetId, {
      reliable: true,
      serialization: 'json',
    });
    invitation.connection = connection;
    bindConnection(connection);
    try {
      await waitForConnection(connection);
      if (pendingInvitations.get(invitationId) !== invitation) {
        throw new Error('Lời mời này không còn hợp lệ.');
      }
      emit({ type: 'invite-sent', name: cleanName });
      return { type: 'invite-sent', name: cleanName };
    } catch (error) {
      removeInvitation(invitationId);
      if (connection.open) connection.close();
      throw peerError(error);
    }
  }

  function handleHostMessage(connection, message) {
    const requestId = message.requestId;
    if (message.type === 'join-request') {
      if (!room || message.code !== room.code) {
        sendResponse(connection, 'error', requestId, {
          code: 'room_not_found',
          message: 'Không tìm thấy phòng này.',
        });
        return;
      }
      addHostMember(connection, message.player || {}, requestId);
      return;
    }
    if (message.type === 'invite-response') {
      const invitation = pendingInvitations.get(message.invitationId);
      if (!invitation || invitation.connection !== connection || invitation.peerId !== connection.peer) {
        sendResponse(connection, 'error', requestId, {
          code: 'invite_expired',
          message: 'Lời mời này không còn hợp lệ.',
        });
        return;
      }
      if (!message.accepted) {
        removeInvitation(invitation.id);
        sendResponse(connection, 'invite-declined', requestId);
        setTimeout(() => { if (connection.open) connection.close(); }, 100);
        return;
      }
      addHostMember(connection, message.player || {}, requestId, invitation.id);
      return;
    }
    if (message.type === 'invite-request') {
      const requester = room && room.players.find(member => member.id === connection.peer);
      if (!requester) {
        sendResponse(connection, 'error', requestId, {
          code: 'room_required',
          message: 'Bạn không còn ở trong phòng.',
        });
        return;
      }
      createInvitation(message.name).then(
        () => sendResponse(connection, 'invite-sent', requestId, { name: message.name }),
        error => sendResponse(connection, 'error', requestId, { code: error.code, message: error.message }),
      );
      return;
    }
    if (message.type === 'leave-room') {
      removeHostMember(connection);
      sendResponse(connection, 'room-left', requestId);
      return;
    }
    if (message.type === 'player-profile') {
      const member = room && room.players.find(player => player.id === connection.peer);
      if (!member) return;
      member.hero = normalizeHero(message.hero);
      member.palette = message.palette && typeof message.palette === 'object' ? { ...message.palette } : {};
      publishHostRoom();
      return;
    }
    if (message.type === 'player-state') {
      const member = room && room.players.find(player => player.id === connection.peer);
      if (!member || !Number.isFinite(message.x) || !Number.isFinite(message.y)) return;
      const state = {
        ...message,
        id: member.id,
        name: member.name,
        hero: member.hero,
        palette: member.palette,
      };
      member.state = state;
      updateRemotePlayer(state);
      for (const client of hostConnections.values()) {
        if (client.open) sendData(client, { type: 'player-state', player: state });
      }
      return;
    }
    if (message.type === 'enemy-hit') {
      emit({ ...message, type: 'enemy-hit', playerId: connection.peer });
      return;
    }
    if (message.type === 'stage-skip-vote') {
      const vote = {
        type: 'stage-skip-vote',
        playerId: connection.peer,
        active: !!message.active,
      };
      emit(vote);
      for (const client of hostConnections.values()) {
        if (client.open) sendData(client, vote);
      }
      return;
    }
    if (message.type === 'item-drop-spawn') {
      const drop = message.drop && typeof message.drop === 'object'
        ? { ...message.drop, ownerId: connection.peer } : null;
      if (!drop || !drop.uid || !drop.type) return;
      const payload = { type: 'item-drop-spawn', drop };
      emit(payload);
      for (const client of hostConnections.values()) {
        if (client.open) sendData(client, payload);
      }
      return;
    }
    if (message.type === 'item-drop-pickup') {
      const payload = { type: 'item-drop-pickup', uid: message.uid, playerId: connection.peer };
      if (!payload.uid) return;
      emit(payload);
      for (const client of hostConnections.values()) {
        if (client.open) sendData(client, payload);
      }
      return;
    }
    if (message.type === 'return-to-lobby') {
      if (!room) return;
      room.started = false;
      const ended = { type: 'game-ended', room: snapshot() };
      for (const client of hostConnections.values()) {
        if (client.open) sendData(client, ended);
      }
      emit(ended);
      sendResponse(connection, 'lobby-returned', requestId);
    }
  }

  function handleGuestMessage(connection, message) {
    if (message.type === 'invitation') {
      if (!message.invitationId || !message.roomCode || !message.from || !message.from.name) return;
      incomingInvitations.set(message.invitationId, { connection, invitation: message });
      emit({
        type: 'invite-received',
        invitationId: message.invitationId,
        from: message.from,
        roomCode: message.roomCode,
      });
      return;
    }
    if (message.type === 'host-migration-prepare') {
      const transferredRoom = message.room;
      if (!guestConnection || guestConnection !== connection || !transferredRoom ||
          !Array.isArray(transferredRoom.players) ||
          !transferredRoom.players.some(member => member.id === playerId) ||
          !transferredRoom.players.some(member => member.id === transferredRoom.ownerId)) {
        sendResponse(connection, 'error', message.requestId, {
          code: 'migration_invalid',
          message: 'Dữ liệu chuyển chủ phòng không hợp lệ.',
        });
        return;
      }
      pendingHostMigration = {
        room: snapshot(transferredRoom),
        world: message.world && Array.isArray(message.world.enemies)
          ? {
            enemies: message.world.enemies.map(enemy => ({ ...enemy })),
            stage: message.world.stage ? { ...message.world.stage } : null,
          }
          : null,
      };
      sendResponse(connection, 'host-migration-prepared', message.requestId);
      return;
    }
    if (message.type === 'host-migration-abort') {
      pendingHostMigration = null;
      sendResponse(connection, 'host-migration-aborted', message.requestId);
      return;
    }
    if (message.type === 'host-migration-commit') {
      if (!pendingHostMigration) {
        sendResponse(connection, 'error', message.requestId, {
          code: 'migration_missing',
          message: 'Không có dữ liệu chuyển chủ phòng đang chờ.',
        });
        return;
      }
      const migration = pendingHostMigration;
      pendingHostMigration = null;
      sendResponse(connection, 'host-migration-committed', message.requestId);
      setTimeout(() => {
        beginHostMigration(migration).catch(error => {
          console.error('Host migration failed:', error);
          emit({ type: 'migration-failed', message: error.message });
        });
      }, 350);
      return;
    }
    if (message.type === 'room-joined' || message.type === 'room-update') {
      syncRoom(message.room);
      if (message.type === 'room-joined') {
        guestConnection = connection;
        incomingInvitations.forEach((entry, id) => {
          if (entry.connection === connection) incomingInvitations.delete(id);
        });
      }
      emit(message);
      return;
    }
    if (message.type === 'room-left') {
      room = null;
      guestConnection = null;
      remotePlayers.clear();
      emit(message);
      return;
    }
    if (message.type === 'player-state') {
      updateRemotePlayer(message.player);
      emit(message);
      return;
    }
    if (message.type === 'player-left') {
      remotePlayers.delete(message.id);
      emit(message);
      return;
    }
    if (message.type === 'world-state' || message.type === 'game-start' || message.type === 'game-ended' || message.type === 'stage-skip-vote' || message.type === 'item-drop-spawn' || message.type === 'item-drop-pickup') {
      if (message.room) syncRoom(message.room);
      emit(message);
      return;
    }
    if (message.type === 'invite-declined') emit(message);
  }

  function handleData(connection, message) {
    if (!message || typeof message !== 'object' || Array.isArray(message) || typeof message.type !== 'string') return;
    const request = message.requestId && pendingRequests.get(message.requestId);
    if (request) {
      pendingRequests.delete(message.requestId);
      clearTimeout(request.timer);
      if (message.type === 'error') {
        request.reject(makeError(message.message || 'Kết nối WebRTC thất bại.', message.code));
      } else {
        request.resolve(message);
      }
    }

    const invitationId = pendingInvitationByPeer.get(connection.peer);
    const outgoingInvitation = invitationId && pendingInvitations.get(invitationId);
    const isHostConnection = hostConnections.get(connection.peer) === connection ||
      (outgoingInvitation && outgoingInvitation.connection === connection) ||
      (room && room.ownerId === playerId &&
        (message.type === 'join-request' || message.type === 'invite-response'));
    if (isHostConnection) handleHostMessage(connection, message);
    else handleGuestMessage(connection, message);
  }

  function handleConnectionOpen(connection) {
    if (!room || room.ownerId !== playerId) return;
    const invitationId = pendingInvitationByPeer.get(connection.peer);
    const invitation = invitationId && pendingInvitations.get(invitationId);
    if (!invitation || invitation.connection !== connection || invitation.sent) return;
    invitation.sent = true;
    sendData(connection, {
      type: 'invitation',
      invitationId,
      roomCode: room.code,
      from: { id: playerId, name: playerName },
    });
  }

  function removeHostMember(connection) {
    const member = hostConnections.get(connection.peer);
    if (member !== connection) return;
    hostConnections.delete(connection.peer);
    room.players = room.players.filter(player => player.id !== connection.peer);
    remotePlayers.delete(connection.peer);
    const invitationId = pendingInvitationByPeer.get(connection.peer);
    if (invitationId) removeInvitation(invitationId, false);
    publishHostRoom(connection);
    const left = { type: 'player-left', id: connection.peer };
    emit(left);
    for (const client of hostConnections.values()) {
      if (client.open) sendData(client, left);
    }
  }

  function handleConnectionClose(connection) {
    if (closedConnections.has(connection)) return;
    closedConnections.add(connection);
    const invitationId = pendingInvitationByPeer.get(connection.peer);
    const invitation = invitationId && pendingInvitations.get(invitationId);
    if (invitation && invitation.connection === connection) removeInvitation(invitationId);
    if (roomTransferInProgress) {
      return;
    }
    if (room && room.ownerId === playerId) {
      removeHostMember(connection);
    } else if (guestConnection === connection) {
      guestConnection = null;
      room = null;
      remotePlayers.clear();
      rejectPendingRequests(new Error('Đã mất kết nối với chủ phòng.'));
      emit({ type: 'disconnected' });
    }
    for (const [id, entry] of incomingInvitations) {
      if (entry.connection === connection) incomingInvitations.delete(id);
    }
  }

  function bindConnection(connection) {
    if (boundConnections.has(connection)) return;
    boundConnections.add(connection);
    connection.on('open', () => handleConnectionOpen(connection));
    connection.on('data', message => handleData(connection, message));
    connection.on('close', () => handleConnectionClose(connection));
    connection.on('error', error => console.error('WebRTC data channel error:', error.message));
    if (connection.open) handleConnectionOpen(connection);
  }

  function localPlayer() {
    return {
      id: playerId,
      name: playerName,
      hero: profile.hero,
      palette: { ...profile.palette },
    };
  }

  function validateCanLeaveRoom() {
    if (room && room.ownerId === playerId && room.players.length > 1) {
      throw makeError('Chủ phòng không thể rời khi còn người chơi. Hãy nhờ cả phòng về sảnh trước.', 'host_has_players');
    }
  }

  async function leaveCurrentRoom() {
    validateCanLeaveRoom();
    if (guestConnection) {
      const connection = guestConnection;
      room = null;
      guestConnection = null;
      remotePlayers.clear();
      if (connection.open) {
        try {
          await sendRequest(connection, 'leave-room');
        } finally {
          connection.close();
        }
      }
    } else if (room && room.ownerId === playerId) {
      room = null;
      for (const invitation of pendingInvitations.values()) {
        if (invitation.connection && invitation.connection.open) invitation.connection.close();
      }
      pendingInvitations.clear();
      pendingInvitationByPeer.clear();
      remotePlayers.clear();
    }
  }

  async function leaveRoom() {
    if (!room) return;
    await leaveCurrentRoom();
  }

  function openPeer(id) {
    if (typeof window.Peer !== 'function') {
      return Promise.reject(new Error('Không tải được thư viện PeerJS.'));
    }
    const nextPeer = new window.Peer(id, PEER_OPTIONS);
    peer = nextPeer;
    return new Promise((resolve, reject) => {
      let opened = false;
      const timer = setTimeout(() => {
        if (opened) return;
        nextPeer.destroy();
        reject(new Error('Dịch vụ WebRTC không phản hồi. Hãy kiểm tra kết nối Internet.'));
      }, 15000);
      nextPeer.on('open', peerId => {
        opened = true;
        clearTimeout(timer);
        playerId = peerId;
        resolve(peerId);
      });
      nextPeer.on('connection', bindConnection);
      nextPeer.on('disconnected', () => {
        emit({ type: 'signaling-disconnected' });
      });
      nextPeer.on('error', error => {
        const mapped = peerError(error);
        if (!opened) {
          clearTimeout(timer);
          if (!nextPeer.destroyed) nextPeer.destroy();
          reject(mapped);
        } else if (error.type === 'network' || error.type === 'server-error') {
          console.error('PeerJS signaling error:', error.message);
          emit({ type: 'signaling-disconnected' });
        } else {
          console.error('PeerJS error:', error.message);
        }
      });
    });
  }

  function delay(milliseconds) {
    return new Promise(resolve => setTimeout(resolve, milliseconds));
  }

  async function releasePeer() {
    const currentPeer = peer;
    peer = null;
    if (!currentPeer || currentPeer.destroyed) return;
    await new Promise(resolve => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(finish, 400);
      currentPeer.once('close', finish);
      currentPeer.destroy();
    });
  }

  async function reopenPeer(id) {
    let lastError;
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        return await openPeer(id);
      } catch (error) {
        lastError = error;
        if (error.code !== 'name_taken' || attempt === 5) throw error;
        if (peer && !peer.destroyed) peer.destroy();
        peer = null;
        await delay(350 * (attempt + 1));
      }
    }
    throw lastError || new Error('Không thể khởi động lại kết nối WebRTC.');
  }

  async function beginHostMigration(migration) {
    const previousConnection = guestConnection;
    const transferredRoom = snapshot(migration.room);
    const targetId = transferredRoom.ownerId;
    guestConnection = null;
    room = null;
    remotePlayers.clear();
    if (previousConnection && previousConnection.open) previousConnection.close();

    if (targetId === playerId) {
      hostConnections.clear();
      room = transferredRoom;
      syncRoom(transferredRoom);
      await releasePeer();
      await reopenPeer(targetId);
      emit({ type: 'host-migrated', room: snapshot(), world: migration.world });
      return;
    }

    await delay(1200);
    let lastError;
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        await joinRoom(targetId, 8000);
        return;
      } catch (error) {
        lastError = error;
        await delay(500 + attempt * 350);
      }
    }
    room = null;
    throw lastError || new Error('Không thể kết nối lại với chủ phòng mới.');
  }

  async function transferHost() {
    if (!room || room.ownerId !== playerId) {
      throw makeError('Chỉ chủ phòng mới có thể chuyển quyền chủ phòng.', 'not_room_owner');
    }
    if (room.players.length < 2) {
      room = null;
      return { type: 'host-left' };
    }
    if (roomTransferInProgress) {
      throw makeError('Đang chuyển quyền chủ phòng.', 'migration_in_progress');
    }

    const connectedPlayers = room.players.filter(member =>
      member.id === playerId || (hostConnections.get(member.id) || {}).open);
    const successor = connectedPlayers.find(member => member.id !== playerId);
    if (!successor) {
      throw makeError('Không còn người chơi trực tuyến để nhận quyền chủ phòng.', 'migration_no_successor');
    }
    const remainingPlayers = connectedPlayers.filter(member => member.id !== playerId);
    const transferredRoom = snapshot({
      ...room,
      code: successor.id,
      ownerId: successor.id,
      players: remainingPlayers,
      invitedPlayers: [],
    });
    const connections = remainingPlayers.map(member => hostConnections.get(member.id)).filter(Boolean);
    roomTransferInProgress = true;

    try {
      const preparation = await Promise.all(connections.map(connection =>
        sendRequest(connection, 'host-migration-prepare', {
          room: transferredRoom,
          world: latestWorldState,
        })));
      if (preparation.some(response => response.type !== 'host-migration-prepared')) {
        throw new Error('Người chơi chưa sẵn sàng nhận quyền chủ phòng.');
      }

      const acknowledgements = await Promise.all(connections.map(connection =>
        sendRequest(connection, 'host-migration-commit')));
      if (acknowledgements.some(response => response.type !== 'host-migration-committed')) {
        throw new Error('Không thể xác nhận chuyển quyền chủ phòng.');
      }

      for (const invitation of pendingInvitations.values()) {
        if (invitation.connection && invitation.connection.open) invitation.connection.close();
      }
      pendingInvitations.clear();
      pendingInvitationByPeer.clear();
      hostConnections.clear();
      room = null;
      remotePlayers.clear();
      emit({ type: 'host-migration-complete', room: transferredRoom });
      return { type: 'host-migration-complete', room: transferredRoom };
    } catch (error) {
      await Promise.all(connections.filter(connection => connection.open).map(connection =>
        sendRequest(connection, 'host-migration-abort').catch(() => null)));
      for (const [id, connection] of hostConnections) {
        if (!connection.open) {
          hostConnections.delete(id);
          room.players = room.players.filter(member => member.id !== id);
        }
      }
      throw error;
    } finally {
      roomTransferInProgress = false;
    }
  }

  function connect(name, hero, palette) {
    const cleanName = typeof name === 'string' ? name.normalize('NFKC').trim() : '';
    if (!NAME_PATTERN.test(cleanName)) {
      return Promise.reject(makeError('Tên cần dài 2–16 ký tự.', 'invalid_name'));
    }
    if (peer && !peer.destroyed && playerName.toLowerCase() === cleanName.toLowerCase()) {
      profile = {
        hero: normalizeHero(hero),
        palette: palette && typeof palette === 'object' ? { ...palette } : {},
      };
      return Promise.resolve({ id: playerId, name: playerName });
    }
    if (peer && !peer.destroyed) peer.destroy();
    peer = null;
    room = null;
    guestConnection = null;
    playerId = null;
    playerName = cleanName;
    profile = {
      hero: normalizeHero(hero),
      palette: palette && typeof palette === 'object' ? { ...palette } : {},
    };
    remotePlayers.clear();
    incomingInvitations.clear();
    pendingInvitations.clear();
    pendingInvitationByPeer.clear();
    hostConnections.clear();
    latestWorldState = null;
    pendingHostMigration = null;
    rejectPendingRequests(new Error('Đang kết nối WebRTC.'));

    return openPeer(peerIdForName(cleanName)).then(id => ({ id, name: playerName }));
  }

  function createRoom() {
    if (!peer || peer.destroyed || !playerId) {
      return Promise.reject(new Error('Chưa kết nối dịch vụ WebRTC.'));
    }
    if (room && room.ownerId === playerId) return Promise.resolve(snapshot());
    if (room && room.players.length > 1) {
      return Promise.reject(makeError('Bạn đang ở trong một phòng có người chơi khác.', 'host_has_players'));
    }
    room = {
      code: playerId,
      ownerId: playerId,
      started: false,
      players: [localPlayer()].map(member => ({ ...member, state: null })),
      invitedPlayers: [],
    };
    emit({ type: 'room-created', room: snapshot() });
    return Promise.resolve(snapshot());
  }

  async function joinRoom(code, connectionTimeout = 15000) {
    const targetId = typeof code === 'string' ? code.trim() : '';
    if (!targetId || targetId === playerId) {
      throw makeError('Mã phòng không hợp lệ.', 'invalid_room');
    }
    await leaveCurrentRoom();
    const connection = peer.connect(targetId, { reliable: true, serialization: 'json' });
    guestConnection = connection;
    bindConnection(connection);
    try {
      await waitForConnection(connection, connectionTimeout);
      return await sendRequest(connection, 'join-request', { code: targetId, player: localPlayer() });
    } catch (error) {
      if (guestConnection === connection) guestConnection = null;
      if (connection.open) connection.close();
      throw peerError(error);
    }
  }

  function acceptInvite(code, invitationId) {
    const entry = incomingInvitations.get(invitationId);
    if (!entry || entry.invitation.roomCode !== code) {
      return Promise.reject(makeError('Lời mời này không còn hợp lệ.', 'invite_expired'));
    }
    try {
      validateCanLeaveRoom();
    } catch (error) {
      return Promise.reject(error);
    }
    const connection = entry.connection;
    return leaveCurrentRoom().then(async () => {
      guestConnection = connection;
      const response = await sendRequest(connection, 'invite-response', {
        invitationId,
        accepted: true,
        player: localPlayer(),
      });
      if (response.type !== 'room-joined') {
        throw new Error('Chủ phòng chưa xác nhận lời mời.');
      }
      return response;
    });
  }

  function declineInvite(invitationId) {
    const entry = incomingInvitations.get(invitationId);
    if (!entry) return Promise.resolve();
    incomingInvitations.delete(invitationId);
    const connection = entry.connection;
    if (connection.open) connection.close();
    return Promise.resolve();
  }

  function invitePlayer(name) {
    if (!room) return Promise.reject(makeError('Hãy tạo hoặc vào phòng trước khi mời.', 'room_required'));
    if (room.ownerId === playerId) return createInvitation(name);
    if (!guestConnection || !guestConnection.open) {
      return Promise.reject(new Error('Mất kết nối với chủ phòng.'));
    }
    return sendRequest(guestConnection, 'invite-request', { name });
  }

  function startGame(mode) {
    if (!room) return Promise.reject(makeError('Hãy tạo hoặc vào phòng trước khi bắt đầu.', 'room_required'));
    if (room.ownerId !== playerId) {
      return Promise.reject(makeError('Chỉ chủ phòng mới có thể bắt đầu ván chơi.', 'not_room_owner'));
    }
    room.mode = typeof mode === 'string' && mode.length <= 40 ? mode : 'STAGE CLEARING';
    room.started = true;
    latestWorldState = null;
    const message = { type: 'game-start', room: snapshot() };
    for (const connection of hostConnections.values()) {
      if (connection.open) sendData(connection, message);
    }
    return Promise.resolve(message);
  }

  function returnToLobby() {
    if (!room) return Promise.reject(makeError('Bạn không còn ở trong phòng.', 'room_required'));
    if (room.ownerId === playerId) {
      room.started = false;
      const message = { type: 'game-ended', room: snapshot() };
      for (const connection of hostConnections.values()) {
        if (connection.open) sendData(connection, message);
      }
      emit(message);
      return Promise.resolve({ type: 'lobby-returned' });
    }
    if (!guestConnection) return Promise.reject(new Error('Mất kết nối với chủ phòng.'));
    return sendRequest(guestConnection, 'return-to-lobby');
  }

  function setProfile(hero, palette) {
    profile = {
      hero: normalizeHero(hero),
      palette: palette && typeof palette === 'object' ? { ...palette } : {},
    };
    if (!room) return;
    if (room.ownerId === playerId) {
      const member = room.players.find(player => player.id === playerId);
      if (member) Object.assign(member, profile);
      publishHostRoom();
    } else if (guestConnection && guestConnection.open) {
      sendData(guestConnection, { type: 'player-profile', ...profile });
    }
  }

  function publishState(state) {
    const now = performance.now();
    if (now - lastStateSent < 50 || !room) return;
    lastStateSent = now;
    const player = { ...localPlayer(), ...state, id: playerId, name: playerName };
    if (room.ownerId === playerId) {
      const member = room.players.find(entry => entry.id === playerId);
      if (member) member.state = player;
      for (const connection of hostConnections.values()) {
        if (connection.open) sendData(connection, { type: 'player-state', player });
      }
    } else if (guestConnection && guestConnection.open) {
      sendData(guestConnection, { type: 'player-state', ...player });
    }
  }

  function publishWorld(enemies, stage) {
    const now = performance.now();
    if (now - lastWorldSent < 100 || !room || room.ownerId !== playerId) return;
    lastWorldSent = now;
    latestWorldState = {
      enemies: enemies.map(enemy => ({ ...enemy })),
      stage: stage ? { ...stage } : null,
    };
    const message = { type: 'world-state', ownerId: playerId, enemies, stage };
    for (const connection of hostConnections.values()) {
      if (connection.open) sendData(connection, message);
    }
  }

  function sendEnemyHit(enemyId, damage, kind, critical = false, itemEffects = null, itemBonus = false) {
    if (room && room.ownerId !== playerId && guestConnection && guestConnection.open) {
      sendData(guestConnection, { type: 'enemy-hit', enemyId, damage, kind, critical, itemEffects, itemBonus });
    }
  }

  function sendStageSkipVote(active) {
    if (!room) return;
    const message = { type: 'stage-skip-vote', active: !!active };
    if (room.ownerId === playerId) {
      emit({ ...message, playerId });
      for (const connection of hostConnections.values()) {
        if (connection.open) sendData(connection, { ...message, playerId });
      }
    } else if (guestConnection && guestConnection.open) {
      sendData(guestConnection, message);
    }
  }

  function sendItemDropSpawn(drop) {
    if (!room || !drop) return;
    const message = { type: 'item-drop-spawn', drop };
    if (room.ownerId === playerId) {
      emit({ ...message, drop: { ...drop, ownerId: drop.ownerId || null } });
      for (const connection of hostConnections.values()) {
        if (connection.open) sendData(connection, { ...message, drop: { ...drop, ownerId: drop.ownerId || null } });
      }
    } else if (guestConnection && guestConnection.open) {
      sendData(guestConnection, message);
    }
  }

  function sendItemDropPickup(uid) {
    if (!room || !uid) return;
    const message = { type: 'item-drop-pickup', uid };
    if (room.ownerId === playerId) {
      emit({ ...message, playerId });
      for (const connection of hostConnections.values()) {
        if (connection.open) sendData(connection, { ...message, playerId });
      }
    } else if (guestConnection && guestConnection.open) {
      sendData(guestConnection, message);
    }
  }

  window.MULTIPLAYER = {
    connect,
    createRoom,
    joinRoom,
    invitePlayer,
    startGame,
    leaveRoom,
    transferHost,
    returnToLobby,
    setProfile,
    publishState,
    publishWorld,
    sendEnemyHit,
    sendStageSkipVote,
    sendItemDropSpawn,
    sendItemDropPickup,
    get connected() { return !!peer && !peer.destroyed && !!playerId; },
    get playerId() { return playerId; },
    get playerName() { return playerName; },
    get room() { return room; },
    get remotePlayers() {
      const now = performance.now();
      return [...remotePlayers.values()].map(entry => interpolatePlayer(entry, now));
    },
    acceptInvite,
    declineInvite,
    peerIdForName,
  };
})();
