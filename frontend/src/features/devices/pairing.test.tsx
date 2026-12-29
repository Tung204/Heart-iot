import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PAIRING_BLE, pairingCodeFrom, pairingLink } from '@heart-iot/contracts/devices';
import { renderApp, renderPage, SESSION, SUBJECT, mockResponse, type FetchHandler } from '../../test/utils';
import { DevicesPage } from './DevicesPage';

const CODE = 'A3B7K9Q2W';
function api() {
  const claims: unknown[] = [];
  const handler: FetchHandler = (url, init) => {
    if (url.endsWith('/me')) return mockResponse(SESSION);
    if (url.endsWith('/subjects')) return mockResponse({ items: [SUBJECT] });
    if (url.endsWith('/claim')) {
      claims.push(JSON.parse(String(init?.body)));
      return mockResponse({ device: { id: SUBJECT.id, serial: 'SN-1', label: 'Vòng', status: 'active', firmwareVersion: null, lastSeenAt: null, createdAt: '2026-11-14T00:00:00.000Z', assignedSubjectId: SUBJECT.id }, assignmentId: SUBJECT.id, subjectId: SUBJECT.id });
    }
    return mockResponse({ items: [] });
  };
  return { claims, handler };
}

/** Vòng đeo giả theo đúng giao thức trong hợp đồng. */
function fakeBand(first: object) {
  const listeners: Array<() => void> = [];
  const encode = (value: object) => new DataView(new TextEncoder().encode(JSON.stringify(value)).buffer);
  const status = {
    value: undefined as DataView | undefined,
    addEventListener: (_: string, listener: () => void) => listeners.push(listener),
    startNotifications: () => Promise.resolve(),
    readValue: () => Promise.resolve(encode(first)),
  };
  const written: unknown[] = [];
  const wifi = { writeValueWithResponse: (bytes: Uint8Array) => { written.push(JSON.parse(new TextDecoder().decode(bytes))); return Promise.resolve(); } };
  const requestDevice = vi.fn(() => Promise.resolve({
    name: 'HeartIoT-01', addEventListener: () => undefined,
    gatt: { disconnect: () => undefined, connect: () => Promise.resolve({ getPrimaryService: () => Promise.resolve({
      getCharacteristic: (id: string) => Promise.resolve(id === PAIRING_BLE.status ? status : wifi) }) }) },
  }));
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice } });
  return { written, requestDevice, send: (value: object) => { status.value = encode(value); listeners.forEach((listener) => listener()); } };
}
afterEach(() => { Reflect.deleteProperty(navigator, 'bluetooth'); });

describe('Kết nối vòng đeo', () => {
  it('mã QR là đường dẫn mở thẳng trang; mã lạ bị bỏ qua', () => {
    expect(pairingCodeFrom(pairingLink('https://vi-du.test', CODE))).toBe(CODE);
    expect(pairingCodeFrom(' a3b-7k9 q2w ')).toBe(CODE);
    expect(pairingCodeFrom('https://trang-khac.test/')).toBeNull();
    expect(pairingCodeFrom('A3B7K9Q0W')).toBeNull();
  });

  it('mở từ QR của camera điện thoại: điền sẵn mã nhưng chờ xác nhận gắn cho ai', async () => {
    const { claims, handler } = api();
    renderApp(`/app/devices?code=${CODE}`, handler);
    expect(await screen.findByLabelText(/^Mã vòng đeo/)).toHaveValue(CODE);
    expect(claims).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Gắn vòng đeo' }));
    await waitFor(() => expect(claims).toEqual([{ claimCode: CODE }]));
  });

  it('Bluetooth: đưa Wi-Fi thẳng cho vòng đeo, sai thì báo, có mã thì tự gắn; mật khẩu không lên máy chủ', async () => {
    const band = fakeBand({ state: 'need_wifi' });
    const { claims, handler } = api();
    const { container } = renderPage(<DevicesPage />, handler);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Tìm qua Bluetooth/ }));
    expect(band.requestDevice).toHaveBeenCalledWith({ filters: [{ services: [PAIRING_BLE.service] }] });
    await user.type(await screen.findByLabelText(/^Tên Wi-Fi/), 'Nha Ba');
    await user.type(screen.getByLabelText(/^Mật khẩu Wi-Fi/), 'mat-khau-wifi');
    await user.click(screen.getByRole('button', { name: 'Kết nối' }));
    expect(band.written).toEqual([{ ssid: 'Nha Ba', password: 'mat-khau-wifi' }]);
    act(() => band.send({ state: 'wifi_failed' }));
    expect(screen.getByText(/không vào được Wi-Fi/)).toBeInTheDocument();
    act(() => band.send({ state: 'ready', code: CODE }));
    await waitFor(() => expect(claims).toEqual([{ claimCode: CODE }]));
    expect(JSON.stringify(claims)).not.toContain('mat-khau-wifi');
    expect(container.innerHTML).not.toContain('mat-khau-wifi');
  });

  it('vòng đeo đã có người dùng thì không gắn; không có Bluetooth thì ẩn lựa chọn', async () => {
    fakeBand({ state: 'claimed' });
    const { claims, handler } = api();
    const first = renderPage(<DevicesPage />, handler);
    await userEvent.click(await screen.findByRole('button', { name: /^Tìm qua Bluetooth/ }));
    expect(await screen.findByText(/đã có người dùng/)).toBeInTheDocument();
    expect(claims).toHaveLength(0);
    first.unmount();
    Reflect.deleteProperty(navigator, 'bluetooth');
    renderPage(<DevicesPage />, handler);
    await screen.findByRole('button', { name: /^Quét mã QR/ });
    expect(screen.queryByRole('button', { name: /^Tìm qua Bluetooth/ })).not.toBeInTheDocument();
  });
});
