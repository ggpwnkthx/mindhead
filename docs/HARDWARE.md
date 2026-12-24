# Hardware

A board on your desk, for an agent in any container, on any host. Plug it into the
machine Mindhead runs on, and switch it on for an agent under Environment, Hardware, or for
all of a project's agents in its settings.

![An agent on another host that has just talked to a board with esptool. Under Environment, two boards of this machine are switched on for it, each with its address](hardware.png)

```sh
mindhead devices                                    # what is plugged in, and who has it
mindhead device share "CP2102N USB to UART Bridge Controller" blink-driver
mindhead device share /dev/ttyACM0 --project blink  # every agent in it; --off ends it
```

The agent finds it with `mindhead devices`, at an address like `rfc2217://localhost:2217`.
That is a serial port over a network connection, resets included, and everything built on
pyserial takes it in place of `/dev/ttyACM0`:

```sh
esptool --port rfc2217://localhost:2217 write-flash 0x0 merged.bin
idf.py -p rfc2217://localhost:2217 flash
```

- **ESP32 and the like.** Flashing with automatic reset works, both through a USB-to-serial
  chip and through the USB port that the S3, C3 and C6 have built in. When a board goes
  away while it restarts, the connection stays, and it's the same board when it's back.
- **The toolchain.** Install it in the workspace (`pip install esptool`), or give the
  project an image that has it, like `espressif/idf`.
- **One at a time.** Two agents can have the same board, but only one program can use it.
  The other one is told who that is.
- **Which port to use.** If your board has two, take the one marked UART or COM. Through
  its own USB port, a program on the board can pose as a keyboard for your computer. Why
  that matters is in [SECURITY.md](SECURITY.md).

On Linux you may have to be in the group `dialout`; Mindhead says so. In WSL, attach the
board with `usbipd` first.

It does serial lines only. Not JTAG and other debug probes, not USB as such, and not tools
that insist on a path in `/dev`, like espflash. A board that is plugged into a remote host
isn't found either.
