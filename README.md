# IterX Fly

Fly a pixel-art fighter over islands with the keyboard, pointer, gamepad, or the IterX USB motion controller. The repository is divided into the browser game under `software/` and the ESP32-S3 controller firmware under `firmware/`.

This software is a PCB-compatible adaptation of the public [Fly source on UI8 Remix](https://remix.ui8.ai/fly), based on upstream revision 44 of the `fighterv2` variant.

## Play locally

Install Node.js 22.12 or later and run these commands from the repository root:

~~~sh
cd software
npm ci
npm start
~~~

Alternatively, double-click `software/Start.cmd`.

Open the local URL printed by Vite. Use the on-screen tutorial for keyboard, pointer, and gamepad controls. To control the aircraft with the board, open the game in desktop Chrome or Edge, connect the board over USB, and select **Connect Device**. Keep the board level and still until calibration finishes.

The PCB CENTER button has two roles:

- before the game connects, or while calibration is incomplete: restart calibration;
- after the game connects and calibration is ready: hold the aircraft cannon trigger.

The browser accepts the firmware's newline-delimited JSON frames over Web Serial at 115200 baud. Invalid frames or a 300 ms input timeout return the motion controls to neutral.

## Build the controller firmware

The firmware targets the ESP32-S3 flight controller with a GY-521 IMU. With PlatformIO Core installed, run:

~~~sh
cd firmware
pio run
~~~

To flash the connected controller, run `pio run --target upload`. The firmware reads I²C on GPIO4 (SDA) and GPIO5 (SCL) and sends newline-delimited JSON over USB serial at 115200 baud. GPIO6 reads the active-low CENTER / cannon button. The current firmware identifies itself as `p40-0.1.1`.

## Verify the software build

~~~sh
cd software
npm ci
npm run build
~~~

The generated `software/dist/` directory is intentionally ignored by Git.

## Credits and PCB design

The original Fly game was created by [@creativedash on X](https://x.com/creativedash). The [original game and source code](https://remix.ui8.ai/fly) are available on UI8 Remix.

The flight controller PCB was designed by [iterX](https://iterx.ai). The original PCB design files are pending open-source release.
