# Pip, Boba, Miso, Taro และ Sunny

[ดูทั้ง 12 ท่าในมุมใกล้](Friends-Motion.mp4) · [ดูทั้งสี่ตัวในตลาด](../applebell/Cast.mp4) · [เปิดฉากใน Blender](../applebell/Applebell.blend)

![Pip, Boba และ Miso กับรถเข็น](Friends.png)

| ตัวละคร | รถเข็น | จุดขยับเฉพาะตัว | โมเดล |
| --- | --- | --- | --- |
| Pip แพนด้าแดง | ส้ม Tangerine | หูซ้ายขวากระดิกเหลื่อมกัน ปอยผมเด้ง หางลายแกว่งตามจังหวะเลี้ยว | [Blender](Pip.blend) · [GLB](Pip.glb) |
| Boba เพนกวิน | ฟ้า Sky | เดินโยก แว่นขยับเบา ๆ ปลายผ้าพันคอสองข้างสะบัดคนละจังหวะ จะงอยปากขยับตามรอยยิ้ม | [Blender](Boba.blend) · [GLB](Boba.glb) |
| Miso กระต่ายหูตก | ชมพู Berry | หูยาวเด้งตามแรงก้าว โบ กระเป๋าแครอตและหางปอมขยับแยกกัน | [Blender](Miso.blend) · [GLB](Miso.glb) |
| Taro แรคคูน | ม่วง Grape | เอียงหัว องุ่นเด้ง หางฟูลายปล้องแกว่ง | [Blender](Taro.blend) · [GLB](Taro.glb) |
| Sunny แมวส้ม | เหลือง Honey | กระดิกหู ดอกทานตะวันเด้ง หางโค้งปลายครีม | [Blender](Sunny.blend) · [GLB](Sunny.glb) |

สีรถของ Miso อิงกระต่ายใน[ภาพออกแบบตัวละคร](../player-characters-v1.png) ป้ายในเดโมใช้ชมพูเข้ม ส่วนสีม่วงของป้ายคะแนนในเกมเดิมยังอยู่ตามเดิม

## ดูและแก้ท่า

เปิดไฟล์เดี่ยวใน Blender 5.3 กด Space ดูตามเครื่องหมายใน Timeline ทั้ง 615 เฟรมที่ 30 fps ใช้[ช่วงเฟรมเดียวกับ Mochi](../mochi-mint/animated/README.md) วิดีโอแสดงทั้งสามตัวพร้อมกันจาก GLB โดยตัดเฟรมสุดท้ายของแต่ละท่าออก รวม 603 เฟรม หรือ 20.1 วินาที

- เลือก Armature ที่ลงท้ายด้วย `_Rig` ใน Outliner แล้วเปิด Overlays เพื่อดูโครงใน Pose Mode ลำตัวและใบหน้าแยกแทร็กใน NLA Editor
- แก้สีหน้าที่ Shape Keys ของเมช `_Face` มี 14 ค่าควบคุม รวมการกะพริบตาซ้ายขวา ขยิบตา หันสายตา และยิ้ม
- `Grip.L/R` ตามกระดูก `Cart` ส่วน `Foot.L/R` ตาม `Root` แขนและขาใช้ Stretch To ใน Blender และส่งออกเป็นคีย์เฟรมใน GLB ท่า Celebrate ปล่อยมือเพื่อกระโดดโบกมือ
- ใน Applebell.blend คอลเลกชัน 11 มีริกทั้งสามตัวแยกกัน ชื่อ Pip ในคอลเลกชัน 08 เป็นแอปเปิลบนตาชั่ง ส่วนริกของแพนด้าแดงชื่อ `Pip_Rig`

## สร้างซ้ำ

เรียกจากโฟลเดอร์เกม คำสั่งนี้สร้างไฟล์เดี่ยว .blend และ .glb ทับในโฟลเดอร์นี้ หากแก้โมเดลด้วยมือให้บันทึกเป็นอีกไฟล์ก่อน ฉากตลาดเก็บสำเนาของแต่ละตัวไว้ในไฟล์ฉากโดยตรง

```sh
for name in Pip Boba Miso Taro Sunny
do
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --disable-autoexec design/mochi-mint/mochi-mint.blend --python-exit-code 1 -P design/friends/build.py -- "$name"
done
node design/friends/check.mjs
```

สคริปต์ตรวจทุกเฟรมของ GLB ทั้ง 36 คลิป รวมรอยต่อของ Idle, Run, Frozen และ Stunned ระยะมือจากด้ามรถ ความสูงล้อ และการทำงานของกระดูกเสริมและสีหน้า
