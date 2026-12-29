import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PAIRING_BLE, pairingStatusSchema, pairingWifiSchema, type PairingStatus } from '@heart-iot/contracts/devices';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { PasswordField, TextField } from '../../components/Field';

export const canUseBluetooth = () => typeof navigator !== 'undefined' && 'bluetooth' in navigator;

type Step = 'searching' | 'wifi' | 'connecting' | 'done';

const readStatus = (value: DataView): PairingStatus | null => {
  try { return pairingStatusSchema.parse(JSON.parse(new TextDecoder().decode(value))); }
  catch { return null; }
};

/**
 * Ghép qua Bluetooth: chọn vòng đeo, đưa Wi-Fi cho nó, chờ nó lên mạng và trả mã ghép.
 * Mật khẩu Wi-Fi chỉ đi thẳng tới vòng đeo, không gửi lên máy chủ và không lưu lại.
 */
export function BluetoothPairing({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const [step, setStep] = useState<Step>('searching');
  const [name, setName] = useState('');
  const [ssid, setSsid] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const device = useRef<BluetoothDevice | null>(null);
  const wifi = useRef<BluetoothRemoteGATTCharacteristic | null>(null);
  const alive = useRef(true);
  const done = useRef(false);

  useEffect(() => {
    alive.current = true;
    void connect();
    return () => {
      alive.current = false;
      device.current?.gatt?.disconnect();
    };
    // Chỉ mở hộp chọn một lần, ngay sau khi người dùng bấm.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handle = (status: PairingStatus | null) => {
    if (!alive.current || !status || done.current) return;
    if (status.state === 'ready' && status.code) {
      done.current = true;
      setStep('done');
      onCode(status.code);
    } else if (status.state === 'claimed') setProblem('Vòng đeo này đã có người dùng. Cần tháo khỏi hồ sơ cũ trước.');
    else if (status.state === 'wifi_failed') {
      setProblem('Vòng đeo không vào được Wi-Fi. Kiểm tra lại tên và mật khẩu.');
      setStep('wifi');
    } else setStep(status.state === 'connecting' ? 'connecting' : 'wifi');
  };

  async function connect() {
    setProblem(null);
    setStep('searching');
    try {
      const chosen = await navigator.bluetooth.requestDevice({ filters: [{ services: [PAIRING_BLE.service] }] });
      device.current = chosen;
      if (!alive.current) return;
      setName(chosen.name ?? 'Vòng đeo');
      chosen.addEventListener('gattserverdisconnected', () => {
        if (alive.current && !done.current) setProblem('Mất kết nối Bluetooth. Để vòng đeo gần máy rồi tìm lại.');
      });
      const service = await (await chosen.gatt!.connect()).getPrimaryService(PAIRING_BLE.service);
      wifi.current = await service.getCharacteristic(PAIRING_BLE.wifi);
      const status = await service.getCharacteristic(PAIRING_BLE.status);
      status.addEventListener('characteristicvaluechanged', () => {
        if (status.value) handle(readStatus(status.value));
      });
      await status.startNotifications();
      handle(readStatus(await status.readValue()));
    } catch (cause) {
      if (!alive.current) return;
      setProblem(
        cause instanceof DOMException && cause.name === 'NotFoundError'
          ? 'Chưa chọn vòng đeo nào. Bật vòng đeo, để gần máy rồi tìm lại.'
          : 'Chưa kết nối được. Kiểm tra Bluetooth của máy đã bật chưa.',
      );
    }
  }

  const sendWifi = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = pairingWifiSchema.safeParse({ ssid: ssid.trim(), password });
    if (!parsed.success) {
      setProblem('Nhập tên Wi-Fi; mật khẩu có ít nhất 8 ký tự hoặc để trống.');
      return;
    }
    setProblem(null);
    setStep('connecting');
    try {
      await wifi.current?.writeValueWithResponse(new TextEncoder().encode(JSON.stringify(parsed.data)));
      setPassword('');
    } catch {
      if (!alive.current) return;
      setStep('wifi');
      setProblem('Chưa gửi được Wi-Fi cho vòng đeo. Thử lại.');
    }
  };

  return (
    <div className="ble-pair">
      {problem ? <Alert tone="warning">{problem}</Alert> : null}
      {step === 'wifi' && !done.current ? (
        <form className="people-form" onSubmit={(event) => void sendWifi(event)} noValidate>
          <p>Đã thấy <strong>{name}</strong>. Cho vòng đeo dùng Wi-Fi nào?</p>
          <TextField id="pair-ssid" label="Tên Wi-Fi" required autoComplete="off" value={ssid} onChange={(event) => setSsid(event.target.value)} />
          <PasswordField id="pair-password" label="Mật khẩu Wi-Fi" autoComplete="off" value={password} onChange={(event) => setPassword(event.target.value)} />
          <div className="people-form__actions">
            <Button type="submit">Kết nối</Button>
            <Button variant="subtle" onClick={onClose}>Hủy</Button>
          </div>
        </form>
      ) : (
        <>
          {problem ? null : (
            <p role="status">
              {step === 'connecting' ? 'Vòng đeo đang vào Wi-Fi…' : step === 'done' ? 'Đang gắn vòng đeo…' : 'Chọn vòng đeo trong danh sách của trình duyệt…'}
            </p>
          )}
          <div className="people-form__actions">
            {problem ? <Button onClick={() => void connect()}>Tìm lại</Button> : null}
            <Button variant="subtle" onClick={onClose}>Đóng</Button>
          </div>
        </>
      )}
    </div>
  );
}
