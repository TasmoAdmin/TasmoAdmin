const test = require("node:test");
const assert = require("node:assert/strict");

const {
  detectDevicePlatform,
  determineUpgradePlan,
  resolveUpdateTarget,
  runWithConcurrency,
  shouldTreatStatusAsSuccessful,
  getFailureDetails,
  describeReportedVersion,
  getReportedVersion,
  isMinimalFirmwareResponse,
  isUpgradeStepComplete,
} = require("../../resources/js/device_update_logic.js");

const minimalFirmwareResponse = { Command: "Unknown", Input: "Status 0" };

test("manual uploads stay pending while the device reports its pre-update version", () => {
  assert.equal(
    shouldTreatStatusAsSuccessful({
      beforeVersion: "14.4.0(TasmoCompiler-esp8266generic)",
      currentVersion: "14.4.0(TasmoCompiler-esp8266generic)",
      targetVersion: "",
    }),
    false,
  );
});

test("manual uploads succeed once the reported version changes", () => {
  assert.equal(
    shouldTreatStatusAsSuccessful({
      beforeVersion: "14.4.0(TasmoCompiler-esp8266generic)",
      currentVersion: "14.4.1(TasmoCompiler-esp8266generic)",
      targetVersion: "",
    }),
    true,
  );
});

test("targeted uploads still require the exact target version", () => {
  assert.equal(
    shouldTreatStatusAsSuccessful({
      beforeVersion: "14.4.0(tasmota)",
      currentVersion: "14.4.1(tasmota)",
      targetVersion: "14.4.2",
    }),
    false,
  );
});

test("manual upload failures report the unchanged version context", () => {
  assert.deepEqual(
    getFailureDetails({
      beforeVersion: "14.4.0(tasmota)",
      currentVersion: "14.4.0(tasmota)",
      targetVersion: "",
    }),
    {
      key: "BLOCK_UPDATE_ERROR_VERSION_NOT_CHANGED",
      values: ["14.4.0(tasmota)"],
    },
  );
});

test("platform detection keeps ESP8266 devices on ESP8266 firmware targets", () => {
  assert.equal(
    detectDevicePlatform({
      StatusFWR: {
        Hardware: "ESP8285",
        Version: "14.4.0(tasmota)",
      },
    }),
    "esp8266",
  );
});

test("platform detection identifies ESP32 devices from hardware info", () => {
  assert.equal(
    detectDevicePlatform({
      StatusFWR: {
        Hardware: "ESP32-S3",
        Version: "14.4.0(tasmota32s3)",
      },
    }),
    "esp32",
  );
});

test("target resolution selects the matching platform firmware", () => {
  assert.deepEqual(
    resolveUpdateTarget(
      {
        esp8266: {
          otaUrl: "http://example.test/tasmota.bin.gz",
          targetVersion: "14.4.1",
        },
        esp32: {
          otaUrl: "http://example.test/tasmota32.bin",
          targetVersion: "14.4.2",
        },
      },
      {
        StatusFWR: {
          Hardware: "ESP32-D0WDQ6",
          Version: "14.4.0(tasmota32)",
        },
      },
    ),
    {
      otaUrl: "http://example.test/tasmota32.bin",
      targetVersion: "14.4.2",
    },
  );
});

test("target resolution falls back to the default target for manual uploads", () => {
  assert.deepEqual(
    resolveUpdateTarget(
      {
        default: {
          otaUrl: "http://example.test/upload.bin",
          targetVersion: "",
        },
      },
      {
        StatusFWR: {
          Hardware: "ESP8285",
          Version: "14.4.0(tasmota)",
        },
      },
    ),
    {
      otaUrl: "http://example.test/upload.bin",
      targetVersion: "",
    },
  );
});

test("legacy ESP8266 auto updates are blocked with manual path guidance", () => {
  assert.deepEqual(
    determineUpgradePlan(
      {
        source: "automatic",
        otaUrl: "http://example.test/tasmota.bin.gz",
        minimalOtaUrl: "http://example.test/tasmota-minimal.bin.gz",
        targetVersion: "14.4.2",
      },
      {
        StatusFWR: {
          Hardware: "ESP8266EX",
          Version: "6.5.0(tasmota)",
        },
      },
    ),
    {
      type: "blocked",
      key: "BLOCK_UPDATE_LEGACY_PATH_REQUIRED",
      values: ["6.5.0(tasmota)", "14.4.2", "9.1.3"],
    },
  );
});

test("ESP8266 auto updates can stage minimal before final once legacy multi-hop is not required", () => {
  assert.deepEqual(
    determineUpgradePlan(
      {
        source: "automatic",
        otaUrl: "http://example.test/tasmota.bin.gz",
        minimalOtaUrl: "http://example.test/tasmota-minimal.bin.gz",
        targetVersion: "14.4.2",
      },
      {
        StatusFWR: {
          Hardware: "ESP8285",
          Version: "9.1.3(tasmota)",
        },
      },
    ),
    {
      type: "staged",
      steps: [
        {
          kind: "minimal",
          otaUrl: "http://example.test/tasmota-minimal.bin.gz",
          targetVersion: "",
        },
        {
          kind: "final",
          otaUrl: "http://example.test/tasmota.bin.gz",
          targetVersion: "14.4.2",
        },
      ],
    },
  );
});

test("legacy ESP8266 manual uploads still use the staged minimal path", () => {
  assert.deepEqual(
    determineUpgradePlan(
      {
        source: "manual",
        otaUrl: "http://example.test/tasmota.bin.gz",
        minimalOtaUrl: "http://example.test/tasmota-minimal.bin.gz",
        targetVersion: "14.4.2",
      },
      {
        StatusFWR: {
          Hardware: "ESP8266EX",
          Version: "6.5.0(tasmota)",
        },
      },
    ),
    {
      type: "staged",
      steps: [
        {
          kind: "minimal",
          otaUrl: "http://example.test/tasmota-minimal.bin.gz",
          targetVersion: "",
        },
        {
          kind: "final",
          otaUrl: "http://example.test/tasmota.bin.gz",
          targetVersion: "14.4.2",
        },
      ],
    },
  );
});

test("direct updates remain unchanged when no minimal stage is required", () => {
  assert.deepEqual(
    determineUpgradePlan(
      {
        otaUrl: "http://example.test/tasmota32.bin",
        targetVersion: "14.4.2",
      },
      {
        StatusFWR: {
          Hardware: "ESP32-D0WDQ6",
          Version: "14.4.0(tasmota32)",
        },
      },
    ),
    {
      type: "direct",
      steps: [
        {
          kind: "final",
          otaUrl: "http://example.test/tasmota32.bin",
          targetVersion: "14.4.2",
        },
      ],
    },
  );
});

test("Command Unknown without firmware status is recognised as the minimal image", () => {
  assert.equal(isMinimalFirmwareResponse(minimalFirmwareResponse), true);
  assert.equal(
    isMinimalFirmwareResponse({ StatusFWR: { Version: "15.6.0.1(tasmota)" } }),
    false,
  );
  assert.equal(getReportedVersion(minimalFirmwareResponse), "");
  assert.equal(describeReportedVersion(minimalFirmwareResponse), "tasmota-minimal");
  assert.equal(
    describeReportedVersion({ StatusFWR: { Version: "16.0.0(tasmota)" } }),
    "16.0.0(tasmota)",
  );
});

test("minimal step stays pending while the device still runs its old firmware", () => {
  assert.equal(
    isUpgradeStepComplete({
      stepKind: "minimal",
      targetVersion: "",
      beforeVersion: "15.6.0.1(tasmota)",
      response: { StatusFWR: { Version: "15.6.0.1(tasmota)" } },
    }),
    false,
  );
});

test("minimal step completes once the minimal image answers Status 0 with Command Unknown", () => {
  assert.equal(
    isUpgradeStepComplete({
      stepKind: "minimal",
      targetVersion: "",
      beforeVersion: "15.6.0.1(tasmota)",
      response: minimalFirmwareResponse,
    }),
    true,
  );
});

test("final step stays pending while the device still runs the minimal image", () => {
  assert.equal(
    isUpgradeStepComplete({
      stepKind: "final",
      targetVersion: "16.0.0",
      beforeVersion: "",
      response: minimalFirmwareResponse,
    }),
    false,
  );
});

test("final step after the minimal image completes at the target version", () => {
  assert.equal(
    isUpgradeStepComplete({
      stepKind: "final",
      targetVersion: "16.0.0",
      beforeVersion: "",
      response: { StatusFWR: { Version: "16.0.0(tasmota)" } },
    }),
    true,
  );
});

test("manual final step after the minimal image completes once a full firmware reports a version", () => {
  assert.equal(
    isUpgradeStepComplete({
      stepKind: "final",
      targetVersion: "",
      beforeVersion: "",
      response: { StatusFWR: { Version: "14.4.1(tasmota)" } },
    }),
    true,
  );
});

test("runWithConcurrency limits the number of active workers", async () => {
  const active = [];
  let maxActive = 0;
  const worker = async (item) => {
    active.push(item);
    maxActive = Math.max(maxActive, active.length);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active.splice(active.indexOf(item), 1);
    return item;
  };

  const { results, skipped } = await runWithConcurrency(
    [1, 2, 3, 4],
    2,
    worker,
  );

  assert.equal(maxActive, 2);
  assert.deepEqual(results, [1, 2, 3, 4]);
  assert.deepEqual(skipped, []);
});

test("runWithConcurrency treats zero as unlimited", async () => {
  let active = 0;
  let maxActive = 0;
  const worker = async (item) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active -= 1;
    return item;
  };

  await runWithConcurrency([1, 2, 3], 0, worker);

  assert.equal(maxActive, 3);
});

test("runWithConcurrency stops scheduling after a failed result", async () => {
  const started = [];
  let releaseFirst;
  const firstCanFinish = new Promise((resolve) => {
    releaseFirst = resolve;
  });
  const worker = async (item) => {
    started.push(item);
    if (item === "first") {
      await firstCanFinish;
      return "success";
    }
    if (item === "bad") {
      return "failed";
    }
    return "success";
  };

  const run = runWithConcurrency(
    ["first", "bad", "queued-1", "queued-2"],
    2,
    worker,
  );
  await new Promise((resolve) => setImmediate(resolve));
  releaseFirst();
  const { results, skipped } = await run;

  assert.deepEqual(started, ["first", "bad"]);
  assert.equal(results[0], "success");
  assert.equal(results[1], "failed");
  assert.deepEqual(skipped, ["queued-1", "queued-2"]);
});
