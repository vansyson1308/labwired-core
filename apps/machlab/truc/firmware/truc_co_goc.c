/* SPDX-License-Identifier: MIT
 *
 * Một trục động cơ bước có công tắc gốc, ATmega328P 16 MHz (Arduino Nano).
 *
 *   PD2  STEP   mỗi sườn lên là một bước
 *   PD3  DIR    1 là chiều dương; đổi chiều trước xung ít nhất 10 µs
 *   PD4  EN     0 là cấp điện cho động cơ, như các driver bước thông dụng
 *   PB0  GOC    công tắc gốc, 1 là trục đang nằm trong vùng gốc
 *   USART0      115200 8N1
 *
 * Mỗi lệnh một dòng, mỗi lệnh đúng một dòng trả lời:
 *
 *   N<bước mỗi vòng>   200 tới 6400                    K,N,<n>
 *   V<nhịp>            nửa micro giây giữa hai xung    K,V,<n>
 *   P1 / P0            cấp điện, ngắt điện              K,P,<n>     ngắt điện là mất gốc
 *   H                  về gốc                           H,<xung đã phát>
 *   M<+|-><bước>       đi, chỉ khi đã về gốc            T,<bước có dấu>,<vị trí>,<lệch ở gốc>,<số lần gặp gốc>
 *   W<ms>              đứng yên                         K,W,<n>
 *   ?                  hỏi trạng thái                   Q,<đã về gốc>,<vị trí>,<có điện>,<công tắc>
 *
 * Byte bất kỳ tới lúc đang đi là lệnh dừng: xong xung đang phát rồi trả S,<bước có dấu>,<vị trí>.
 * Lệnh bị từ chối trả E,<mã> và không phát xung nào: 1 câu lệnh sai, 2 chưa về gốc, 3 quá tốc độ,
 * 4 chưa cấp điện. Đang chạy mà hỏng trả F,<mã>,<bước có dấu>,<vị trí> và coi như mất gốc:
 * 1 tìm hết đường không thấy gốc, 2 công tắc kẹt ở mức 1, 3 gốc không ở chỗ bộ đếm chờ.
 *
 * Vị trí là số bước đã LỆNH kể từ gốc. Firmware chỉ biết trục có theo kịp hay không ở lúc đi qua công
 * tắc; giữa hai lần đó nó không biết gì. Không có tăng giảm tốc, và nó không biết cơ cấu nào gắn vào trục.
 */
#define F_CPU 16000000UL
#include <avr/interrupt.h>
#include <avr/io.h>
#include <avr/sleep.h>
#include <stdint.h>
#include <util/delay.h>

#define STEP _BV(PD2)
#define DIR _BV(PD3)
#define EN _BV(PD4)
#define HOME _BV(PB0)
#define MIN_TICKS 400 /* 200 us: 5000 bước mỗi giây là nhanh nhất */
#define HOME_TICKS 800
#define SLACK 2 /* lệch ở gốc nhiều hơn chừng này là hỏng */
#define MOST 40000L

enum { DONE, STOPPED, NO_HOME, STUCK, LOST };

static uint16_t turn = 800, ticks = 2500, phase;
static int32_t position, sent;
static int16_t off;
static uint8_t homed, powered, crossings;
static volatile uint8_t due;

ISR(TIMER1_COMPA_vect)
{
	due = 1;
}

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

	put_char(',');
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

static void say(char kind, char what, int32_t v)
{
	put_char(kind);
	if (what) {
		put_char(',');
		put_char(what);
	}
	put_int(v);
	put_char('\n');
}

static void beat(uint16_t every)
{
	TCCR1B = 0;
	TCNT1 = 0;
	OCR1A = every - 1;
	TIFR1 = _BV(OCF1A);
	TIMSK1 = _BV(OCIE1A);
	due = 0;
	TCCR1B = _BV(WGM12) | _BV(CS11);
}

/* Ngủ tới nhịp kế rồi mới đọc công tắc: trục đã có trọn một nhịp để tới chỗ. */
static uint8_t wait_home(void)
{
	cli();
	while (!due) {
		sei();
		sleep_cpu();
		cli();
	}
	due = 0;
	sei();
	return PINB & HOME;
}

static void pulse(int8_t way)
{
	PORTD |= STEP;
	_delay_us(5);
	PORTD &= (uint8_t)~STEP;
	sent += way;
	position += way;
	if (way > 0)
		phase = phase + 1 == turn ? 0 : phase + 1;
	else
		phase = phase ? phase - 1 : turn - 1;
}

static void face(int8_t way)
{
	if (way > 0)
		PORTD |= DIR;
	else
		PORTD &= (uint8_t)~DIR;
	_delay_us(10);
}

static uint8_t go_home(void)
{
	uint16_t left;

	homed = 0;
	beat(HOME_TICKS);
	if (wait_home()) {
		face(-1);
		for (left = turn / 4; wait_home(); left--) {
			if (!left)
				return STUCK;
			pulse(-1);
		}
		for (left = turn / 50; left; left--) {
			wait_home();
			pulse(-1);
		}
		wait_home();
	}
	face(1);
	for (left = turn + turn / 4; !wait_home(); left--) {
		if (!left)
			return NO_HOME;
		pulse(1);
	}
	position = 0;
	phase = 0;
	homed = 1;
	return DONE;
}

/* Số bước lệch gần nhất, từ -turn/2 tới turn/2. */
static int16_t around(uint16_t p)
{
	return p > turn / 2 ? (int16_t)(p - turn) : (int16_t)p;
}

static uint8_t travel(int8_t way, uint32_t left)
{
	uint8_t was = PINB & HOME, now;

	off = 0;
	crossings = 0;
	face(way);
	beat(ticks);
	for (;;) {
		now = wait_home();
		if (now != was) {
			/* Vùng gốc bắt đầu đúng ở 0: vào từ phía âm, hoặc ra về phía âm. */
			if ((now != 0) == (way > 0)) {
				off = around(way > 0 ? phase : (uint16_t)(phase + 1 == turn ? 0 : phase + 1));
				crossings++;
				if (off > SLACK || off < -SLACK)
					return LOST;
			}
			was = now;
		}
		if (phase == turn / 2 && now)
			return STUCK;
		if (way > 0 ? phase == SLACK + 1 && !now : phase == turn - SLACK - 2 && now)
			return LOST;
		if (!left--)
			return DONE;
		if (UCSR0A & _BV(RXC0)) {
			(void)UDR0;
			return STOPPED;
		}
		pulse(way);
	}
}

static void failed(uint8_t how)
{
	homed = 0;
	put_char('F');
	put_int(how - STOPPED);
	put_int(sent);
	put_int(position);
	put_char('\n');
}

int main(void)
{
	PORTD = (uint8_t)((PORTD & ~(STEP | DIR)) | EN);
	DDRD |= STEP | DIR | EN;
	UCSR0A = _BV(U2X0);
	UBRR0 = 16;
	UCSR0C = _BV(UCSZ01) | _BV(UCSZ00);
	UCSR0B = _BV(RXEN0) | _BV(TXEN0);
	set_sleep_mode(SLEEP_MODE_IDLE);
	sleep_enable();
	sei();
	say('B', 0, 1);

	for (;;) {
		char what = get_char(), sign = 0, c;
		uint32_t v = 0;
		uint8_t digits = 0, good = 1, how;

		if (what == '\n')
			continue;
		while ((c = get_char()) != '\n') {
			if (!sign && !digits && what == 'M' && (c == '+' || c == '-'))
				sign = c;
			else if (c < '0' || c > '9' || ++digits > 5)
				good = 0;
			else
				v = v * 10 + (uint8_t)(c - '0');
		}
		sent = 0;
		if (good && what == '?' && !digits) {
			put_char('Q');
			put_int(homed);
			put_int(position);
			put_int(powered);
			put_int((PINB & HOME) != 0);
			put_char('\n');
		} else if (good && what == 'N' && v >= 200 && v <= 6400 && v % 8 == 0) {
			turn = (uint16_t)v;
			homed = 0;
			say('K', what, (int32_t)v);
		} else if (good && what == 'V' && digits && v <= 65535) {
			if (v < MIN_TICKS) {
				say('E', 0, 3);
				continue;
			}
			ticks = (uint16_t)v;
			say('K', what, (int32_t)v);
		} else if (good && what == 'P' && digits && v <= 1) {
			if (v)
				PORTD &= (uint8_t)~EN;
			else
				PORTD |= EN;
			powered = (uint8_t)v;
			if (!v)
				homed = 0;
			_delay_us(10);
			say('K', what, (int32_t)v);
		} else if (good && what == 'W' && v >= 1 && v <= 10000) {
			for (uint32_t k = v; k; k--)
				_delay_ms(1);
			say('K', what, (int32_t)v);
		} else if (good && what == 'H' && !digits) {
			if (!powered) {
				say('E', 0, 4);
				continue;
			}
			how = go_home();
			if (how != DONE)
				failed(how);
			else
				say('H', 0, sent);
		} else if (good && what == 'M' && sign && v >= 1 && v <= MOST) {
			if (!powered || !homed) {
				say('E', 0, powered ? 2 : 4);
				continue;
			}
			how = travel(sign == '+' ? 1 : -1, v);
			if (how == DONE || how == STOPPED) {
				put_char(how == DONE ? 'T' : 'S');
				put_int(sent);
				put_int(position);
				if (how == DONE) {
					put_int(off);
					put_int(crossings);
				}
				put_char('\n');
			} else
				failed(how);
		} else
			say('E', 0, 1);
	}
}
