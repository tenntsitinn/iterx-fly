#include <Arduino.h>
#include <Wire.h>
#include <math.h>

// PCB v6 wiring recovered from the original firmware.
constexpr int SDA_PIN = 4, SCL_PIN = 5;
constexpr uint8_t IMU = 0x68;
constexpr float RAD = PI / 180.0f;
constexpr int WINDOW = 200;
float q[4] = {1,0,0,0}, reference[4]={1,0,0,0}, bias[3] = {};
float mean[6] = {}, m2[6] = {};
int count = 0;
bool ready = false, sensor = false;
uint32_t seq = 0, previous = 0, outputAt = 0, retryAt = 0;
String command;
bool button=false, lastRaw=false;
uint32_t buttonAt=0;

bool writeRegister(uint8_t reg, uint8_t value) {
  Wire.beginTransmission(IMU);
  Wire.write(reg);
  Wire.write(value);
  return Wire.endTransmission() == 0;
}
bool readRegisters(uint8_t reg, uint8_t *data, int size) {
  Wire.beginTransmission(IMU);
  Wire.write(reg);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(IMU, (uint8_t)size) != size) return false;
  for (int i=0;i<size;i++) data[i]=Wire.read();
  return true;
}
void resetWindow() {
  count=0;
  memset(mean,0,sizeof(mean));
  memset(m2,0,sizeof(m2));
}
void center() {
  ready=false;
  resetWindow();
}
bool initialize() {
  uint8_t id;
  if (!readRegisters(0x75,&id,1) || (id!=0x68 && id!=0x70)) return false;
  if (!writeRegister(0x6b,1) || !writeRegister(0x6c,0) ||
      !writeRegister(0x1a,3) || !writeRegister(0x19,4) ||
      !writeRegister(0x1b,0) || !writeRegister(0x1c,0)) return false;
  if (id==0x70 && !writeRegister(0x1d,3)) return false;
  center();
  return true;
}
void calibrate(const float *a, const float *g) {
  float magnitude=sqrtf(a[0]*a[0]+a[1]*a[1]+a[2]*a[2]);
  // Require gravity and a roughly level board. Compare stability to the
  // window mean, allowing a constant gyro bias to be measured.
  if (magnitude<0.90f || magnitude>1.10f || a[2]<0.85f ||
      fabsf(a[0])>0.25f || fabsf(a[1])>0.25f) {resetWindow();return;}
  float values[6]={a[0],a[1],a[2],g[0],g[1],g[2]};
  for (int i=0;i<6;i++) {
    float limit=i<3?0.035f:0.8f;
    if ((i>=3 && fabsf(values[i])>15) ||
        (count>5 && fabsf(values[i]-mean[i])>limit)) {resetWindow();return;}
  }
  count++;
  for (int i=0;i<6;i++) {
    float delta=values[i]-mean[i];
    mean[i]+=delta/count;
    m2[i]+=delta*(values[i]-mean[i]);
  }
  if (count<WINDOW) return;
  for (int i=0;i<6;i++) {
    float maxVariance=i<3?0.0001f:0.09f;
    if (m2[i]/(count-1)>maxVariance) {resetWindow();return;}
  }
  for (int i=0;i<3;i++) bias[i]=mean[i+3];
  float r=atan2f(mean[1],mean[2])*.5f;
  float p=atan2f(-mean[0],hypotf(mean[1],mean[2]))*.5f;
  q[0]=cosf(r)*cosf(p);q[1]=sinf(r)*cosf(p);
  q[2]=cosf(r)*sinf(p);q[3]=-sinf(r)*sinf(p);
  memcpy(reference,q,sizeof(q));
  ready=true;
}
void update(const float *a,const float *g,float dt) {
  float gx=(g[0]-bias[0])*RAD, gy=(g[1]-bias[1])*RAD, gz=(g[2]-bias[2])*RAD;
  float norm=sqrtf(a[0]*a[0]+a[1]*a[1]+a[2]*a[2]);
  if (norm>0.85f && norm<1.15f) {
    float ax=a[0]/norm, ay=a[1]/norm, az=a[2]/norm;
    float vx=2*(q[1]*q[3]-q[0]*q[2]);
    float vy=2*(q[0]*q[1]+q[2]*q[3]);
    float vz=q[0]*q[0]-q[1]*q[1]-q[2]*q[2]+q[3]*q[3];
    gx+=1.5f*(ay*vz-az*vy);
    gy+=1.5f*(az*vx-ax*vz);
    gz+=1.5f*(ax*vy-ay*vx);
  }
  float w=q[0],x=q[1],y=q[2],z=q[3];
  q[0]+=(-x*gx-y*gy-z*gz)*dt*.5f;
  q[1]+=(w*gx+y*gz-z*gy)*dt*.5f;
  q[2]+=(w*gy-x*gz+z*gx)*dt*.5f;
  q[3]+=(w*gz+x*gy-y*gx)*dt*.5f;
  norm=sqrtf(q[0]*q[0]+q[1]*q[1]+q[2]*q[2]+q[3]*q[3]);
  if (!isfinite(norm) || norm<0.1f) {center();return;}
  for (float &v:q) v/=norm;
}
void setup() {
  pinMode(6,INPUT_PULLUP);
  Serial.begin(115200);
  Wire.begin(SDA_PIN,SCL_PIN,100000);
  Wire.setTimeOut(20);
  delay(100);
  sensor=initialize();
  previous=micros();
}
void loop() {
  bool raw=digitalRead(6)==LOW;
  if(raw!=lastRaw){lastRaw=raw;buttonAt=millis();}
  if(millis()-buttonAt>=30 && raw!=button) {
    button=raw;
    // With no game attached, CENTER keeps its original calibration role.
    // Once a serial client is connected and calibration is ready, the same
    // button is reported to the game as a held cannon trigger instead.
    if(button && (!ready || !Serial)) center();
  }
  while (Serial.available()) {
    char c=Serial.read();
    if(c==10) {
      command.trim();
      command.replace(" ","");
      command.replace("	","");
      if(command==R"({"cmd":"center"})") center();
      command="";
    } else if(command.length()<128) command+=c;
    else command="";
  }
  uint32_t now=micros();
  if(now-previous<10000) return;
  float dt=(now-previous)*1e-6f;previous=now;
  if(!sensor && millis()-retryAt>1000) {retryAt=millis();sensor=initialize();}
  uint8_t data[14];
  if(sensor) {
    if(!readRegisters(0x3b,data,14)) {sensor=false;center();}
    else {
      float a[3],g[3];
      for(int i=0;i<3;i++) {
        a[i]=(int16_t)((data[i*2]<<8)|data[i*2+1])/16384.0f;
        g[i]=(int16_t)((data[8+i*2]<<8)|data[9+i*2])/131.0f;
      }
      if(!ready) calibrate(a,g);
      else if(dt<0.1f) update(a,g,dt);
      else center();
    }
  }
  if(millis()-outputAt<25) return;
  outputAt=millis();
  const float w=reference[0],x=-reference[1],y=-reference[2],z=-reference[3];
  float out[4]={w*q[0]-x*q[1]-y*q[2]-z*q[3],
                w*q[1]+x*q[0]+y*q[3]-z*q[2],
                w*q[2]-x*q[3]+y*q[0]+z*q[1],
                w*q[3]+x*q[2]-y*q[1]+z*q[0]};
  float roll=atan2f(2*(out[0]*out[1]+out[2]*out[3]),1-2*(out[1]*out[1]+out[2]*out[2]))/RAD;
  float pitch=asinf(constrain(2*(out[0]*out[2]-out[3]*out[1]),-1.0f,1.0f))/RAD;
  float yaw=atan2f(2*(out[0]*out[3]+out[1]*out[2]),1-2*(out[2]*out[2]+out[3]*out[3]))/RAD;
  Serial.printf(R"({"v":1,"seq":%lu,"t_ms":%lu,"roll":%.3f,"pitch":%.3f,"yaw":%.3f,"button":%s,"sensor":"%s","cal":"%s","valid":%s,"progress":%d,"fw":"fly-0.1.1","q":[%.6f,%.6f,%.6f,%.6f]})" "\n",
    (unsigned long)seq++,(unsigned long)millis(),roll,pitch,yaw,button?"true":"false",sensor?"ok":"missing",ready?"ready":"calibrating",ready&&sensor?"true":"false",ready?100:count*100/WINDOW,out[0],out[1],out[2],out[3]);
}
