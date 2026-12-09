# Sisu spare-part database — merge notes

Merged 2026-12-08 (Europe/Amsterdam) by Data Merger Bot from the three data-bot outputs
(out/data-bot, out/data-bot-2, out/data-bot-3: pages.csv and parts.csv only; shared-check files NOT appended).

## Result
- sisu-pages.csv / sisu-pages.json: 37 page rows, 37 distinct source_photo, every name in page-order.txt once.
- sisu-parts.csv / sisu-parts.json: 508 part rows (data-bot 210 + data-bot-2 90 + data-bot-3 208).
- Pages ordered by page-order.txt; parts by the same photo order, printed row order kept inside each photo.
- Columns, names and order unchanged. check_status = needs_review on every row. cropped_image blank. No stock column.
- No transcribed text was rewritten. Only drive_file_id was filled in (all other values are copied as the data bots wrote them).
- row_count equals the part rows per source_photo on all 37 pages. part_number equals part_number_printed without spaces on all 508 rows (blank only where both blank).
- JSON equals CSV (same keys, values, order; all values strings, as in the source JSON).

## drive_file_id
Filled on all 37 pages from folder "Fotos sizu" (id 1O-jQwt-r7PoPGv8Cus3M6csluCpvfnSJ) on the riooberman Drive (owner riooberman@gmail.com), matched by file name. 37 of 37 photos found, none missing. The rioobermanb Drive was not used.

## Page codes
- 20261208_161139.jpg (INSTRUCTIONS): page_code left BLANK. No catalogue code and no printed page number. 0 part rows.
- 20261208_161149.jpg: page_code 45 = printed page number (kept). 0 part rows.
- Text pages from data-bot-2/3 keep their printed page numbers (4, 5, 7, 12, 13, 16, 18, and 6 on 161340 which has a parts line; see source notes).
- No page_code was changed in the merge, so no part row needed updating.
- 21-15-54 is on two photos and both are kept (continuation sheets, not duplicates):
  - 20261208_161507.jpg: pos 1-25 (27 rows: two unnumbered "Delivery pipe assy" lines, 8368 52420 and 8368 52427, have blank pos)
  - 20261208_161127.jpg: pos 26-33 (8 rows)
  Identify a line by engine + page_code + pos + part number + source_photo, not by page code alone.

## FLAG: needs a second look (all rows unchanged, check_status needs_review)
- **20261208_161258.jpg (9-15-52 CYLINDER HEAD) pos 14, Sokka/Pin, 8959 59140 (part_number 895959140), qty 2.** A dirt stain covers the left of the first digit. The visible shape is an 8 and the swarm check accepted it, but it stays flagged. Digits not changed.
- 20261208_161258.jpg pos 13 Stud bolt, notes M10x75: the "1" is partly under a stain.
- 20261208_161258.jpg pos 15-17 (8368 59110, 8368 59109, 8366 40853): order numbers under the same stain, readable.
- 20261208_161507.jpg rows pos 17-25 (21-15-54): lower contrast, fingerprint smudges over rows 10-25.
- 20261208_161529.jpg pos 12, 6155 71014 (26-15-59): ink mark over one digit, read as 1.
- 20261208_161537.jpg rows 25-26 (8368 52403, 8363 38984; 27-15-52): faintly printed, judged legible.

## Other things worth knowing (copied as printed, not changed)
- Blank order numbers (part_number and part_number_printed both blank), 7 rows: 161157 pos 3 and 5; 161236 pos 5, 11, 12; 161500 pos 15; 161546 pos 1.
- Qty printed as "x" (kept as x), 20 rows: 161317 pos 14 (Välilevy); 161514 pos 2 and the 18 following Asetuslevy lines with blank pos.
- Blank qty (not printed): 42 rows, all on 161216 (10 rows) and 161245 (32 rows).
- Blank pos: 81 rows (not invented). Main ones: 161245 (32), 161514 (18), 161216 (17), 161210 (4), 161507 (2); one each on 161121, 161133, 161251, 161310, 161317, 161500, 161546, 161552.
- Other source-note items kept as printed: 161454 pos 1 notes "/EO" and pos 25 notes "5131"; 161546 pos 15 "8863 86160" (not the usual 8363 prefix); 161340 pos 1 diagram callout reads 5 but table pos 1; printed spellings such as "Valve quide", "DELEVERED", "Zylinderaufbuchse" kept.
- Notes-column alignment on 161157, 161204, 161222, 161227 (angled photos): S2 marks on 161157 pos 13-15 (third has a dashed line), "M12 x 35" on 161227 pos 7 with a dashed line. Source bots asked for a check in review.
- "++" nesting is not stored: plus signs removed, included_in_assembly = yes (single column convention from the data bots).
- Page codes: the middle group prints like "1S" and was read as 15 (e.g. 34-15-3). En-dashes were written as ASCII hyphens.
- Catalogue qty is the quantity in that assembly, not stock aboard.

## Not done / out of scope
- Deutz not started. No cropping. No other bots contacted. Sources and originals untouched (SHA-256 checked before and after).
