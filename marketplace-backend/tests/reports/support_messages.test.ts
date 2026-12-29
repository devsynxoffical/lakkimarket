import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../../src/app';
import { FirebaseAuthProvider } from '../../src/config/firebase';

test('anyone can write to support, signed in or not', async () => {
  const saved: Array<Record<string, unknown>> = [];
  const prisma = {
    user: {
      findUnique: async ({ where }: { where: { firebaseUid: string } }) =>
        where.firebaseUid === 'fb-user' ? { id: 'user-1' } : null,
    },
    supportMessage: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        saved.push(data);
        return { id: 'message-1', createdAt: new Date() };
      },
    },
  } as unknown as PrismaClient;
  const firebaseAuth = {
    isConfigured: () => true,
    verifyIdToken: async (token: string) => {
      if (token !== 'good') throw new Error('expired');
      return { uid: 'fb-user' };
    },
  } as unknown as FirebaseAuthProvider;

  const server = http.createServer(createApp({ prisma, firebaseAuth }));
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  const send = async (body: Record<string, unknown>, token?: string) => {
    const res = await fetch(`http://127.0.0.1:${port}/api/v1/reports`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    return res.status;
  };

  try {
    // The body that app versions already in use send.
    const body = {
      targetType: 'SUPPORT_PROBLEM',
      targetId: 'guest',
      reason: 'Problem',
      details: 'Photos do not load',
    };
    assert.equal(await send(body, 'good'), 201);
    assert.equal(await send({ ...body, contact: '03001234567' }), 201);
    assert.equal(await send(body, 'expired'), 201);
    assert.deepEqual(
      saved.map((m) => [m.reporterId, m.type, m.contact]),
      [
        ['user-1', 'PROBLEM', null],
        [null, 'PROBLEM', '03001234567'],
        [null, 'PROBLEM', null],
      ],
    );

    assert.equal(await send({ ...body, details: 'abc' }), 400);
    assert.equal(await send({ ...body, targetType: 'OTHER' }), 400);
    assert.equal(saved.length, 3);
  } finally {
    server.close();
  }
});
