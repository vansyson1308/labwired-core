/* SPDX-License-Identifier: MIT
 *
 * Một trục động cơ bước, ATmega328P 16 MHz (Arduino Nano). Chỉ phát LỆNH cho một trục:
 *
 *   PD2  STEP   mỗi sườn lên là một bước
 *   PD3  DIR    1 là chiều dương; đổi xong mới có xung
 *   USART0      115200 8N1
 *
 * Lệnh "+<số bước>\n" hoặc "-<số bước>\n". Xong thì trả "T,<bước đã phát>,<vị trí theo bộ đếm>\n".
 * Lệnh hỏng thì trả "E\n" và không phát xung nào. Lúc khởi động: "A,1\n".
 *
 * Firmware không biết con trượt, góc hay milimét. Nó cũng không có cảm biến gốc: vị trí 0 là chỗ
 * trục đứng lúc bật nguồn, và số trả về là số đã LỆNH, không phải số đo.
 */
#define F_CPU 16000000UL
#include <avr/io.h>
#include <stdint.h>
#include <util/delay.h>

#define STEP _BV(PD2)
#define DIR _BV(PD3)
#define MOST 20000

static void put_char(char c)
{
	while (!(UCSR0A & _BV(UDRE0)))
		;
	UDR0 = (uint8_t)c;
}

static void put_int(int32_t v)
{
	char buf[10];
	uint8_t n = 0;

	if (v < 0) {
		put_char('-');
		v = -v;
	}
	do {
		buf[n++] = (char)('0' + v % 10);
		v /= 10;
	} while (v);
	while (n)
		put_char(buf[--n]);
}

static char get_char(void)
{
	while (!(UCSR0A & _BV(RXC0)))
		;
	return (char)UDR0;
}

int main(void)
{
	int32_t position = 0;

	PORTD &= (uint8_t)~(STEP | DIR);
	DDRD |= STEP | DIR;
	UCSR0A = _BV(U2X0);
	UBRR0 = 16;
	UCSR0C = _BV(UCSZ01) | _BV(UCSZ00);
	UCSR0B = _BV(RXEN0) | _BV(TXEN0);
	put_char('A');
	put_char(',');
	put_char('1');
	put_char('\n');

	for (;;) {
		char sign = get_char();
		uint32_t want = 0;
		uint8_t digits = 0, good = sign == '+' || sign == '-';
		char c;

		while ((c = get_char()) != '\n') {
			if (c < '0' || c > '9' || ++digits > 5)
				good = 0;
			else
				want = want * 10 + (uint8_t)(c - '0');
		}
		if (!good || !want || want > MOST) {
			put_char('E');
			put_char('\n');
			continue;
		}
		if (sign == '+')
			PORTD |= DIR;
		else
			PORTD &= (uint8_t)~DIR;
		_delay_us(10);
		for (uint16_t k = 0; k < (uint16_t)want; k++) {
			PORTD |= STEP;
			_delay_us(5);
			PORTD &= (uint8_t)~STEP;
			position += sign == '+' ? 1 : -1;
			_delay_us(195);
		}
		put_char('T');
		put_char(',');
		put_int((int32_t)want);
		put_char(',');
		put_int(position);
		put_char('\n');
	}
}
