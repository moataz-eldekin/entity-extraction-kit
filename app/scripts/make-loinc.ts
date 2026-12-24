/**
 * Makes config/loinc.json: the LOINC codes that this kit knows. Names and units are written here, by hand. The official name and the
 * version of every code come from the public LOINC lookup at tx.fhir.org, and a code that is not there stops the script. Free, no key.
 *
 *   npx tsx scripts/make-loinc.ts
 *
 * One line: the names as people write them | code units ... | code units ...     "-" = this test has no unit to write
 * More codes than one on a line means that the note alone cannot say which one it is. The app then shows a choice.
 */
import { writeFileSync } from "node:fs";

const MOLES = "mmol/L,mEq/L,meq/L";
const TABLE = `
BP, blood pressure | 85354-9 -,mmHg
systolic blood pressure, SBP | 8480-6 -,mmHg
diastolic blood pressure, DBP | 8462-4 -,mmHg
HR, heart rate, pulse, pulse rate | 8867-4 -,bpm,/min,beats/min
RR, respiratory rate, breathing rate, respirations, resp | 9279-1 -,/min,breaths/min
T, temp, temperature, body temperature | 8310-5 -,F,C,°F,°C,degF,degC
SpO2, pulse ox, pulse oximetry | 59408-5 -,%
O2 sat, O2 sats, sat, sats, oxygen saturation, O2 saturation | 59408-5 % | 2708-6 %
wt, weight, body weight | 29463-7 -,kg,lb,lbs,g
dry weight, dry wt | 8340-2 kg,lb,lbs
ht, height, body height | 8302-2 cm,in,m,ft
BMI, body mass index | 39156-5 -,kg/m2,kg/m²
Na, sodium | 2951-2 ${MOLES}
K, potassium | 2823-3 ${MOLES}
Cl, chloride | 2075-0 ${MOLES}
CO2, bicarbonate, bicarb, HCO3 | 1963-8 ${MOLES} | 2028-9 ${MOLES}
BUN, blood urea nitrogen, urea nitrogen | 3094-0 mg/dL
Cr, creatinine, creat | 2160-0 mg/dL | 14682-9 umol/L,µmol/L
eGFR, GFR | 98979-8 mL/min/1.73m2,mL/min/1.73 m2 | 33914-3 mL/min/1.73m2,mL/min/1.73 m2 | 62238-1 mL/min/1.73m2,mL/min/1.73 m2
glucose, glu, BS, blood sugar, sugar, blood glucose | 2345-7 mg/dL | 2339-0 mg/dL | 41653-7 mg/dL | 14749-6 mmol/L | 15074-8 mmol/L
fasting glucose, fasting blood sugar, FBS | 1558-6 mg/dL | 14771-0 mmol/L
A1c, HbA1c, hemoglobin A1c, Hgb A1c | 4548-4 % | 59261-8 mmol/mol
Ca, calcium | 17861-6 mg/dL | 2000-8 mmol/L
ionized calcium, iCa | 1995-0 ${MOLES}
Mg, magnesium | 19123-9 mg/dL | 2601-3 ${MOLES}
phos, phosphorus, phosphate | 2777-1 mg/dL | 14879-1 mmol/L
alb, albumin | 1751-7 g/dL
total protein | 2885-2 g/dL
T bili, total bilirubin, bilirubin total, bilirubin, bili | 1975-2 mg/dL | 14631-6 umol/L,µmol/L
direct bilirubin, D bili | 1968-7 mg/dL
AST | 1920-8 U/L,IU/L
ALT | 1742-6 U/L,IU/L
ALP, alk phos, alkaline phosphatase | 6768-6 U/L,IU/L
GGT | 2324-2 U/L,IU/L
lipase | 3040-3 U/L,IU/L
amylase | 1798-8 U/L,IU/L
LFTs, LFT, liver function tests, hepatic panel | 24325-3 -
WBC, white blood cells, white count, white blood cell count, leukocytes | 6690-2 K/uL,10^3/uL,x10^3/uL | 26464-8 K/uL,10^3/uL,x10^3/uL
RBC, red blood cells | 789-8 M/uL,10^6/uL | 26453-1 M/uL,10^6/uL
Hgb, Hb, hemoglobin | 718-7 g/dL
Hct, hematocrit | 4544-3 % | 20570-8 %
MCV | 787-2 fL
plt, plts, platelets, platelet count | 777-3 K/uL,10^3/uL,x10^3/uL | 26515-7 K/uL,10^3/uL,x10^3/uL
ANC, absolute neutrophil count, neutrophils | 751-8 K/uL,10^3/uL,x10^3/uL | 26499-4 K/uL,10^3/uL,x10^3/uL
INR | 6301-6 - | 34714-6 -
PT, prothrombin time | 5902-2 s,sec,seconds
PTT, aPTT | 14979-9 s,sec,seconds | 3173-2 s,sec,seconds
D-dimer | 48065-7 | 48066-5 | 48058-2
lactate, lactic acid | 2524-7 ${MOLES} | 32693-4 ${MOLES}
trop, troponin | 10839-9 ng/mL | 6598-7 ng/mL | 89579-7 ng/L,pg/mL | 67151-1 ng/L,pg/mL
troponin I | 10839-9 ng/mL | 89579-7 ng/L,pg/mL
troponin T | 6598-7 ng/mL | 67151-1 ng/L,pg/mL
BNP | 30934-4 pg/mL
NT-proBNP, proBNP | 33762-6 pg/mL
CK, creatine kinase | 2157-6 U/L,IU/L
LDL, LDL cholesterol | 13457-7 mg/dL | 18262-6 mg/dL | 2089-1 mg/dL
HDL, HDL cholesterol | 2085-9 mg/dL
total cholesterol, cholesterol | 2093-3 mg/dL
triglycerides, TG, trigs | 2571-8 mg/dL
lipid panel, lipids | 57698-3 - | 24331-1 -
TSH, thyroid stimulating hormone | 3016-3 mIU/L,uIU/mL,µIU/mL,mU/L
free T4, FT4 | 3024-7 ng/dL
free T3, FT3 | 3051-0 pg/mL
CRP, C-reactive protein | 1988-5 mg/L,mg/dL
ESR, sed rate | 4537-7 mm/h,mm/hr | 30341-2 mm/h,mm/hr
uric acid | 3084-1 mg/dL
ferritin | 2276-4 ng/mL,ug/L,µg/L
B12, vitamin B12 | 2132-9 pg/mL
folate, folic acid | 2284-8 ng/mL
iron | 2498-4 ug/dL,µg/dL
TIBC | 2500-7 ug/dL,µg/dL
vitamin D, vit D, 25-OH vitamin D | 1989-3 ng/mL | 62292-8 ng/mL
PTH, parathyroid hormone | 2731-8 pg/mL
PSA | 2857-1 ng/mL
CEA | 2039-6 ng/mL
AFP, alpha fetoprotein | 1834-1 ng/mL
cortisol | 2143-6 ug/dL,µg/dL
digoxin level | 10535-3 ng/mL
lithium level | 14334-7 ${MOLES}
urine culture, UCx | 630-4 -
blood culture, blood cultures, blood cx, BCx | 600-7 -
stool culture | 625-4 -
UA, urinalysis | 24356-8 - | 24357-6 -
urine pregnancy test, urine hCG, UPT | 2106-3 -
CBC, complete blood count | 58410-2 - | 57021-8 -
BMP, basic metabolic panel, chem 7 | 24321-2 - | 51990-0 -
CMP, comprehensive metabolic panel | 24323-8 -
PHQ-9 | 44261-6 -
GAD-7 | 70274-6 -
peak flow | 33452-4 L/min
urine output | 9192-6 | 9187-6
`;

type Out = { names: string[]; codes: { code: string; name: string; units: string[] }[] };
async function look(code: string): Promise<{ name: string; version: string }> {
  const res = await fetch(`https://tx.fhir.org/r4/CodeSystem/$lookup?system=http://loinc.org&code=${code}&_format=json`, { signal: AbortSignal.timeout(30_000) });
  const p = ((await res.json()) as { parameter?: { name: string; valueString?: string }[] }).parameter ?? [];
  const get = (n: string) => p.find((x) => x.name === n)?.valueString;
  if (!res.ok || !get("display")) throw new Error(`${code} is not in the public list (${res.status}).`);
  return { name: get("display")!, version: get("version")! };
}

async function main() {
  const versions = new Set<string>();
  const tests: Out[] = [];
  const seen = new Map<string, Promise<{ name: string; version: string }>>();
  for (const line of TABLE.trim().split("\n")) {
    const [names, ...codes] = line.split(" | ");
    const got = await Promise.all(codes.map(async (c) => {
      const [code, units] = c.trim().split(/ (.*)/);
      if (!seen.has(code)) seen.set(code, look(code));
      const l = await seen.get(code)!;
      versions.add(l.version);
      return { code, name: l.name, units: units ? units.split(",") : [] };
    }));
    tests.push({ names: names.split(", "), codes: got });
  }
  if (versions.size !== 1) throw new Error(`More than one version: ${[...versions].join(", ")}`);
  writeFileSync("config/loinc.json", `${JSON.stringify({ system: "http://loinc.org", version: [...versions][0], checkedOn: new Date().toISOString().slice(0, 10), checkedAt: "https://tx.fhir.org/r4", tests }, null, 1)}\n`);
  for (const t of tests) console.log(`${t.names[0].padEnd(24)}${t.codes.map((c) => `${c.code} ${c.name}`).join(" || ")}`);
  console.log(`${tests.length} tests, ${seen.size} codes, LOINC ${[...versions][0]}`);
}
main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
