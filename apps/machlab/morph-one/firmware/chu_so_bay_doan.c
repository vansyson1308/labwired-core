/* SPDX-License-Identifier: MIT
 *
 * MORPH ONE - một chữ số bảy đoạn, ATmega328P 16 MHz (Arduino Nano).
 *
 *   PD2..PD7  đoạn a b c d e f
 *   PB0       đoạn g               mức 1 là đoạn bật
 *   USART0    115200 8N1, lệnh và nhật ký
 *
 *         a
 *       f   b
 *         g
 *       e   c
 *         d
 *
 * Mỗi byte nhận được cho đúng MỘT dòng trả lời:
 *   S,<n>,<chữ số>,<mặt nạ định ghi>,<mặt nạ đọc lại từ chân>   byte '0'..'9'
 *   E,<n>,<mã byte>                                              byte khác, chân giữ nguyên
 * Lúc khởi động, khi mọi đoạn đã tắt:
 *   M,1
 *
 * Bảy đoạn nằm trên hai cổng nên không thể ghi trong một lệnh. Dòng S chỉ được
 * gửi SAU khi cả hai cổng đã ghi và đã đọc lại: bên ngoài phải chờ dòng này rồi
 * mới chụp, nếu không có thể thấy nửa chữ số cũ, nửa chữ số mới.
 */
#include <avr/io.h>
#include <avr/pgmspace.h>
#include <stdint.h>

#define PORTD_SEGMENTS 0xFC /* a..f; PD0, PD1 là UART, không được đụng */

/* Bit 0 là a, bit 6 là g. */
static const uint8_t GLYPH[10] PROGMEM = {
	0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F,
};

static void put_char(char c)
{
	while (!(UCSR0A & _BV(UDRE0)))
		;
	UDR0 = (uint8_t)c;
}

static void put_uint(uint16_t v)
{
	char buf[5];
	uint8_t n = 0;

	do {
		buf[n++] = (char)('0' + v % 10);
		v /= 10;
	} while (v);
	while (n)
		put_char(buf[--n]);
}

static void put_field(uint16_t v)
{
	put_char(',');
	put_uint(v);
}

static void show(uint8_t mask)
{
	/* Tính trước, để hai lệnh ghi cổng nằm sát nhau. */
	uint8_t d = (uint8_t)((PORTD & ~PORTD_SEGMENTS) | (uint8_t)(mask << 2));
	uint8_t b = (uint8_t)((PORTB & ~_BV(PB0)) | (mask >> 6));

	PORTD = d;
	PORTB = b;
}

static uint8_t read_back(void)
{
	__asm__ __volatile__("nop"); /* bộ đồng bộ PINx trễ một chu kỳ */
	return (uint8_t)((PIND >> 2) | ((PINB & _BV(PB0)) << 6));
}

int main(void)
{
	uint16_t n = 0;

	show(0);
	DDRD |= PORTD_SEGMENTS;
	DDRB |= _BV(PB0);

	/* 16 MHz, U2X: UBRR 16 = 117647 baud (+2,1 %), như lõi Arduino. */
	UCSR0A = _BV(U2X0);
	UBRR0 = 16;
	UCSR0C = _BV(UCSZ01) | _BV(UCSZ00);
	UCSR0B = _BV(RXEN0) | _BV(TXEN0);

	put_char('M');
	put_field(1);
	put_char('\n');

	for (;;) {
		uint8_t byte, digit, mask, pins;

		while (!(UCSR0A & _BV(RXC0)))
			;
		byte = UDR0;
		n++;
		digit = (uint8_t)(byte - '0');
		if (digit > 9) {
			put_char('E');
			put_field(n);
			put_field(byte);
			put_char('\n');
			continue;
		}
		mask = pgm_read_byte(&GLYPH[digit]);
		show(mask);
		pins = read_back();

		put_char('S');
		put_field(n);
		put_field(digit);
		put_field(mask);
		put_field(pins);
		put_char('\n');
	}
}
