# OUTBREAK SHIFT · เกมจำลอง PPE & Lab

เวอร์ชันเกมจำลองของสถานีฝึกปฏิบัติ PPE & Lab โดยไม่แก้ไขไฟล์ใน `exam-simulator/`

## วิธีเปิดใช้งาน

- **เปิดแบบออฟไลน์ (ไม่ต้องรันเซิร์ฟเวอร์):** ดับเบิลคลิก `game-simulator/standalone.html`
- **เปิดแบบพัฒนา (Live Server):** รันจากโฟลเดอร์หลักของโปรเจกต์
  ```sh
  python3 -m http.server 8765 --bind 127.0.0.1
  ```
  แล้วเปิด `http://127.0.0.1:8765/game-simulator/`

## การสร้างไฟล์ออฟไลน์ใหม่

```sh
node game-simulator/build-standalone.mjs
```
