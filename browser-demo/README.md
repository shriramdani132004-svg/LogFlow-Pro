# LogFlow observability demo

A standalone synthetic telemetry demo, using actual scikit-learn Isolation Forest inference in JavaScript. The fitted model has 48 trees, 1,800 synthetic baseline samples and three input features. The public site does not connect to PostgreSQL, run the original Python pipeline, or process real request logs.

Run `npm test` to verify model parity with scikit-learn, metrics, search/filter and export. Run `npm start` (Python 3 required), then visit http://localhost:4173.

Regenerate the exported model from the project root: `python dashboard_v2/train_export.py browser-demo/dist/forest.json`.
