// SPDX-License-Identifier: MIT
// Sinh sơ đồ nối dây chức năng từ danh mục và đối chiếu với manifest của bo.
import { ACTUATORS, BOARDS, SENSORS } from './registry.js';

export function buildCircuit({ boardId, sensorId, actuatorId }) {
  const sensor = SENSORS[sensorId];
  const actuator = ACTUATORS[actuatorId];
  return {
    boardId,
    nets: [
      { name: 'Tín hiệu cảm biến', from: `${sensorId}.OUT`, to: `${boardId}.${sensor.pin}` },
      { name: 'Tín hiệu điều khiển', from: `${boardId}.${actuator.pin}`, to: `${actuatorId}.IN` },
    ],
  };
}

/** Lỗi nối dây so với board_io mà engine sẽ đọc. Danh sách rỗng là khớp. */
export function checkCircuit(circuit, boardIo) {
  const board = BOARDS[circuit.boardId];
  const errors = [];
  for (const net of circuit.nets) {
    const end = [net.from, net.to].find((e) => e.startsWith(`${circuit.boardId}.`));
    const pin = board.pins[end?.split('.')[1]];
    if (!pin) errors.push(`${net.name}: bo không có chân ${end}`);
    else if (pin.boardIo) {
      const io = boardIo.find((b) => b.id === pin.boardIo);
      if (!io || io.peripheral !== pin.peripheral || io.pin !== pin.pin || io.active_high !== true) {
        errors.push(`${net.name}: manifest của bo không khớp ${pin.peripheral}.${pin.pin}`);
      }
    }
  }
  return errors;
}
