# ห้องฝึกปฏิบัติ PPE & Lab

Open `standalone.html` in a browser to use the simulator without a server. Keep the file in this folder to open the linked local PDFs. After editing the source or dataset, regenerate that copy from the workspace root with `node exam-simulator/build-standalone.mjs`.

For development, run from the workspace root so the application can load the shared dataset and source PDFs.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Open [the simulator](http://127.0.0.1:8765/exam-simulator/). This version loads changes on refresh without a build or dependency installation. Progress belongs to the current browser and location, so the offline and development versions have separate attempts.

Choose เรียนรูบริกทีละขั้น in PPE and select สวม PPE or ถอด PPE. Each lesson saves its place independently and shows the correct technique, criterion scores, eyeglasses rules, and linked PDF pages. Tap the highlighted equipment or use the next button to continue. Walkthroughs save their place separately from scored attempts.

In Lab, เรียนทีละขั้น opens two lessons for the selected case. เลือกสิ่งส่งตรวจ uses the order and receiving lab requirements to compare the specimen, collection device or swab, and transport medium or container. เก็บและส่งสิ่งส่งตรวจ covers the short-note workflow from preparation through handoff. Each lesson saves its place independently per case.

Choose สุ่มจาก 11 เคส to draw a Lab case in any mode. A mock test opens with a suspected-disease scenario. The simulator uses every case before repeating one and saves the draw order separately for each mode. Random tests and manually chosen tests keep separate attempts.

PPE uses the mock rubric with a maximum of 50 points per phase. During donning, pick from the illustrated equipment, speak and mime the action, then record the technique you used. The app scores the recorded choices. A confirmed distractor counts against the current step, and the learner can choose again. A criterion earns full points with no errors, half with one error in equipment, sequence, or technique, and zero with multiple errors or a skipped action.

Lab cases follow the short note from greeting and equipment selection through collection, waste separation, labeling, triple packaging, and handoff. Cases cover bacterial culture, PCR, immunoassays, and serology. Each is worth 33 points, with one point each for choosing the specimen, collection device, and transport medium or container, plus up to two points for each of the other 15 stages. The 24-question Lab review is a separate practice activity.

The WebP scenes are generated training illustrations. Technique feedback and answer keys link to the referenced documents.
