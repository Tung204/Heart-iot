-- Số đo từ bộ giả lập từng được lưu như thiết bị thật nên mất nhãn “Dữ liệu mô phỏng”.
UPDATE "telemetry" SET "source" = 'simulator' WHERE "firmware_version" LIKE '%-sim' AND "source" IN ('http', 'mqtt');
