/* SPDX-License-Identifier: MIT
 *
 * Mạch Lab - bộ điều khiển theo ngưỡng, ATmega328P 16 MHz (Arduino Nano).
 * Bài đầu tiên dùng nó cho đèn sân trường.
 *
 *   ADC0 (A0)  cảm biến 0..5 V, AVcc 5 V làm chuẩn, số lớn = mức cao hơn
 *   PB5  (D13) đèn báo, 1 = thiết bị bật
 *   USART0     115200 8N1, nhật ký và lệnh lấy mẫu
 *
 * Mỗi byte 's' nhận được cho đúng MỘT lần đổi ADC và đúng MỘT quyết định.
 * Số thứ tự n do firmware đếm, nên phía ngoài đối chiếu được mẫu nào đã xử lý.
 *
 *   B,3,<SENSE>,<TH_ON>,<TH_OFF>    lúc khởi động
 *   D,<n>,<adc>,<trước>,<sau>,<chân PB5 đọc lại>
 *
 * Quy ước bằng ngưỡng (theo mã ADC nguyên):
 *   SENSE 0, bật khi thấp        SENSE 1, bật khi cao
 *     adc <  TH_ON   bật           adc >= TH_ON   bật
 *     adc >= TH_OFF  tắt           adc <  TH_OFF  tắt
 *     còn lại        giữ nguyên    còn lại        giữ nguyên
 * TH_ON == TH_OFF là bộ một ngưỡng; khi đó không có vùng "còn lại".
 */
#include <avr/io.h>
#include <stdint.h>

#ifndef TH_ON
#error "Cần -DTH_ON=<mã ADC>"
#endif
#ifndef TH_OFF
#error "Cần -DTH_OFF=<mã ADC>"
#endif
#ifndef SENSE
#error "Cần -DSENSE=0 (bật khi thấp) hoặc -DSENSE=1 (bật khi cao)"
#endif
#if (SENSE == 0 && TH_ON > TH_OFF) || (SENSE == 1 && TH_ON < TH_OFF)
#error "Hai ngưỡng ngược chiều với SENSE"
#endif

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

static uint16_t adc0_read(void)
{
	ADCSRA |= _BV(ADSC);
	while (ADCSRA & _BV(ADSC))
		;
	return ADC;
}

static uint8_t decide(uint16_t adc, uint8_t lamp)
{
#if SENSE == 0
	if (adc < TH_ON)
		return 1;
	if (adc >= TH_OFF)
		return 0;
#else
	if (adc >= TH_ON)
		return 1;
	if (adc < TH_OFF)
		return 0;
#endif
	return lamp;
}

int main(void)
{
	uint16_t n = 0;
	uint8_t lamp = 0;

	PORTB &= (uint8_t)~_BV(PB5);
	DDRB |= _BV(PB5);

	/* 16 MHz, U2X: UBRR 16 = 117647 baud (+2,1 %), như lõi Arduino. */
	UCSR0A = _BV(U2X0);
	UBRR0 = 16;
	UCSR0C = _BV(UCSZ01) | _BV(UCSZ00);
	UCSR0B = _BV(RXEN0) | _BV(TXEN0);

	DIDR0 = _BV(ADC0D);
	ADMUX = _BV(REFS0);
	ADCSRA = _BV(ADEN) | _BV(ADPS2) | _BV(ADPS1) | _BV(ADPS0);
	(void)adc0_read(); /* bỏ lần đổi đầu sau khi bật ADC */

	put_char('B');
	put_field(3);
	put_field(SENSE);
	put_field(TH_ON);
	put_field(TH_OFF);
	put_char('\n');

	for (;;) {
		uint8_t before;
		uint16_t adc;

		while (!(UCSR0A & _BV(RXC0)))
			;
		if (UDR0 != 's')
			continue;

		adc = adc0_read();
		before = lamp;
		lamp = decide(adc, lamp);
		if (lamp)
			PORTB |= _BV(PB5);
		else
			PORTB &= (uint8_t)~_BV(PB5);
		n++;

		put_char('D');
		put_field(n);
		put_field(adc);
		put_field(before);
		put_field(lamp);
		__asm__ __volatile__("nop"); /* bộ đồng bộ PINx trễ một chu kỳ */
		put_field((PINB & _BV(PB5)) ? 1 : 0);
		put_char('\n');
	}
}
