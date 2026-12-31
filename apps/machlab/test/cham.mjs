// SPDX-License-Identifier: MIT
/**
 * Đồng hồ canh treo của các phép thử chạy nhiều engine cùng lúc. Máy CI bận làm một lần chạy 3200 bước mất gần một
 * phút; chậm không phải là điều đang thử ở đây, còn engine treo thật thì vẫn bị bắt, chỉ muộn hơn.
 */
export const SLOW_MS = 300000;
