# IterX Fly

Fly a pixel-art aircraft over islands with the keyboard, pointer, or a USB motion controller. This repository contains the browser game adaptation and the ESP32-S3 controller firmware.

## Play locally

Install Node.js 22.12 or later and run these commands from the repository root:

~~~sh
cd software
npm ci
npm start
~~~

Open the local URL printed by Vite. Use the arrow keys to steer, Shift for thrust, and Space to cycle views. To control the aircraft with the board, open the game in desktop Chrome or Edge, connect the board over USB, and select **Connect Device**. Keep the board level and still until calibration finishes. Press the board’s CENTER button to recalibrate.

## Build the controller firmware

The firmware targets the ESP32-S3 flight controller with a GY-521 IMU. With PlatformIO Core installed, run:

~~~sh
cd firmware
pio run
~~~

To flash the connected controller, run `pio run --target upload`. The firmware reads I²C on GPIO4 (SDA) and GPIO5 (SCL) and sends newline-delimited JSON over USB serial at 115200 baud. GPIO6 reads the active-low CENTER button.

## Credits and PCB design

The original Fly game was created by [@creativedash on X](https://x.com/creativedash). The [original game and source code](https://remix.ui8.ai/fly) are available on UI8 Remix.

The flight controller PCB was designed by [iterX](https://iterx.ai). The original PCB design files are pending open-source release.
