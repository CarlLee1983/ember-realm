# 02: 階梯式屬性獎勵的結構

Type: grilling
Status: open
Blocked by: 01

## Question

屬性獎勵改成階梯式門檻加成（ADR 0004）的結構：每項屬性影響哪些衍生數值（命中、傷害、HP/MP、回復、負重……）、門檻的形狀（每幾點一階、遞增或固定），以及和現行線性公式（`src/core/character.ts` 的 `deriveStats`）怎麼切換。
