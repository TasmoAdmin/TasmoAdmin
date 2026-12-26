import {
  getHumidity,
  getTemp,
  getPressure,
  getSeaPressure,
  getGas,
  getDistance,
  getEnergyPower,
  getRefreshTime,
  onI18nReady,
} from "./app";
import statusRefresh from "./status_refresh";
import toggleConfirmation from "./toggle_confirmation";

var longPressTimer;
const { startStatusRefresh } = statusRefresh;
const {
  confirmAction,
  createTouchConfirmController,
  getToggleConfirmationOptions,
  resolveToggleConfirmationSetting,
} = toggleConfirmation;

const refreshtime = getRefreshTime();

onI18nReady(function () {
  deviceTools();
  updateStatus();

  if (refreshtime) {
    console.log("[Global][Refreshtime]" + refreshtime + "ms");
    startStatusRefresh(updateStatus, refreshtime);
  } else {
    console.log("[Global][Refreshtime]Dont refresh");
  }
});

let statusRefreshing = false;

function updateStatus() {
  if (statusRefreshing) {
    console.log("[Start][updateStatus] already running, skip");
    return;
  }

  const boxes = $("#content .box_device:not(#all_off)").toArray();
  const deviceIds = [
    ...new Set(boxes.map((box) => String($(box).data("device_id")))),
  ];

  if (deviceIds.length === 0) {
    return;
  }

  statusRefreshing = true;
  const timeout = Math.min(boxes.length * 15, 170);

  console.log(
    `[Start][updateStatus] streaming status for ${deviceIds.length} devices`,
  );

  const pending = new Map();
  boxes.forEach(function (box) {
    const deviceId = String($(box).data("device_id"));
    if (!pending.has(deviceId)) {
      pending.set(deviceId, []);
    }
    pending.get(deviceId).push(box);
  });

  sonoff
    .streamAllStatus(
      timeout,
      function (id, data) {
        const deviceId = String(id);
        const deviceBoxes = pending.get(deviceId);
        if (!deviceBoxes) {
          return;
        }
        pending.delete(deviceId);
        deviceBoxes.forEach(function (box) {
          renderBoxStatus($(box), data);
        });
      },
      deviceIds,
    )
    .then(function () {
      // Devices that never produced a result (aborted stream, missing id)
      // get the same error state the old batch response produced.
      pending.forEach(function (deviceBoxes) {
        deviceBoxes.forEach(function (box) {
          showBoxError($(box));
        });
      });
      pending.clear();
    })
    .finally(function () {
      statusRefreshing = false;
    });
}

function renderBoxStatus($box, data) {
  if (
    data &&
    !data.ERROR &&
    !data.WARNING &&
    data !== "" &&
    data !== undefined &&
    data.statusText === undefined
  ) {
    const device_relais = $box.data("device_relais");
    const img = $box.find("img");
    let src =
      config.resource_url +
      "img/device_icons/" +
      img.data("icon") +
      "_%pw.png?v=160";

    const device_status = sonoff.parseDeviceStatus(data, device_relais);

    $box.data("device_state", device_status.toLowerCase());
    src = src.replace("%pw", device_status.toLowerCase());
    img.attr("src", src).parent().removeClass("animated");

    if (device_status === "NONE") {
      $box.data("device_group", "sensor");
    }

    updateBox($box, data, device_status);
    $box.removeClass("error").find(".animated").removeClass("animated");
  } else {
    console.log("ERROR => " + JSON.stringify(data));
    showBoxError($box);
  }
}

function showBoxError($box) {
  $box.addClass("error").find(".animated").removeClass("animated");
  const img = $box.find("img");
  const src =
    config.resource_url +
    "img/device_icons/" +
    img.data("icon") +
    "_error.png?v=160";
  img.attr("src", src);
}

function deviceTools() {
  const toggleConfirmationController = createTouchConfirmController();

  $("#content .box_device:not(#all_off)")
    .on("mousedown touchstart", function () {
      clearTimeout(longPressTimer);
      let device_box = $(this);

      if (device_box.hasClass("disabled")) {
        longPressTimer = setTimeout(function () {
          device_box.addClass("ignoreProtection");
          clearTimeout(longPressTimer);
          setTimeout(function () {
            device_box.addClass("ignoreProtection");
          }, 60 * 1000);
        }, 5 * 1000);
      }
    })
    .on("mouseup mouseleave touchend touchmove", function () {
      clearTimeout(longPressTimer);
    });

  $("#content .box_device:not(#all_off)").on("click", function (e) {
    e.preventDefault();

    let device_box = $(this);
    let device_ip = device_box.data("device_ip");
    let device_id = device_box.data("device_id");
    let device_relais = device_box.data("device_relais");
    let device_group = device_box.data("device_group");
    let device_state = device_box.data("device_state");
    let confirmationEnabled = resolveToggleConfirmationSetting(
      device_box.data("device_confirm_toggle"),
      config.confirm_device_toggles,
    );

    let device_protect_on = device_box.data("device_protect_on");
    let device_protect_off = device_box.data("device_protect_off");

    if (device_group === "sensor") {
      console.log(
        "[Start][updateStatus]skip sensor " + device_box.data("device_ip"),
      );
      return; //relais 1 will update all others
    }

    if ($(this).hasClass("toggled")) {
      console.log(
        "[Start][updateStatus]is toggling " + device_box.data("device_ip"),
      );
      return;
    }

    if (
      device_state === "on" &&
      device_protect_off === 1 &&
      !device_box.hasClass("ignoreProtection")
    ) {
      return;
    }
    if (
      device_state === "off" &&
      device_protect_on === 1 &&
      !device_box.hasClass("ignoreProtection")
    ) {
      return;
    }

    const nextStatusLabel =
      device_state === "on"
        ? $.i18n("SWITCH_STATE_OFF")
        : $.i18n("SWITCH_STATE_ON");
    const deviceName =
      device_box.find(".box_device_name").text().trim() || `#${device_id}`;

    void confirmAction({
      requiresConfirmation: confirmationEnabled,
      confirm: toggleConfirmationController.confirm,
      modalOptions: getToggleConfirmationOptions({
        i18n: $.i18n,
        deviceName,
        nextStatusLabel,
      }),
      onConfirm: function () {
        device_box.addClass("toggled");
        device_box.find("img").shake(3, 5, 500);

        sonoff.toggle(device_ip, device_id, device_relais, function (data) {
          if (data && !data.ERROR && !data.WARNING) {
            let img = device_box.find("img");
            let src =
              config.resource_url +
              "img/device_icons/" +
              img.data("icon") +
              "_%pw.png?v=160";

            let device_status = sonoff.parseDeviceStatus(data, device_relais);

            if (device_status !== undefined) {
              device_box.data("device_state", device_status.toLowerCase());

              src = src.replace("%pw", device_status.toLowerCase());
              img.attr("src", src);

              updateStatus();
            }

            img.parent().removeClass("animated");
            device_box.removeClass("error");
          } else {
            device_box.addClass("error");
            let img = device_box.find("img");
            let src =
              config.resource_url +
              "img/device_icons/" +
              img.data("icon") +
              "_error.png?v=160";
            img.attr("src", src).parent().removeClass("animated");
            console.log(
              "[Start][toggle]ERROR " + device_ip + " => " + data.ERROR ||
                "Unknown Error",
            );
          }
          $("#content .box_device").removeClass("toggled");
        });
      },
    });
  });

  $("#all_off").on("click", function (e) {
    e.preventDefault();
    const boxes = $("#content .box_device:not(#all_off)")
      .toArray()
      .filter(function (box) {
        const boxElement = $(box);
        let device_group = boxElement.data("device_group");
        let device_relais = boxElement.data("device_relais");
        let device_all_off = boxElement.data("device_all_off");

        if (device_group === "multi" && device_relais > 1) {
          return false;
        }

        if (device_group === "sensor") {
          return false;
        }

        return device_all_off === 1;
      });

    if (boxes.length === 0) {
      return;
    }

    const requiresConfirmation = boxes.some((box) =>
      resolveToggleConfirmationSetting(
        $(box).data("device_confirm_toggle"),
        config.confirm_device_toggles,
      ),
    );

    void confirmAction({
      requiresConfirmation,
      confirm: toggleConfirmationController.confirm,
      modalOptions: getToggleConfirmationOptions({
        i18n: $.i18n,
        allOff: true,
      }),
      onConfirm: function () {
        boxes.forEach(function (box) {
          let device_ip = $(box).data("device_ip");
          let device_id = $(box).data("device_id");
          let device_relais = $(box).data("device_relais");

          console.log(
            "[Start][updateStatus]get status from " + $(box).data("device_ip"),
          );

          sonoff.off(device_ip, device_id, device_relais, function (data) {
            if (data && !data.ERROR && !data.WARNING) {
              let img = $(box).find("img");
              let src =
                config.resource_url +
                "img/device_icons/" +
                img.data("icon") +
                "_%pw.png?v=160";

              let device_status = sonoff.parseDeviceStatus(data, device_relais);

              if (device_status !== undefined) {
                $(box).data("device_state", device_status.toLowerCase());

                src = src.replace("%pw", device_status.toLowerCase());
                img.attr("src", src);
              }
              img.parent().removeClass("animated");
              $(box).removeClass("error");
            } else {
              $(box).addClass("error");
              let img = $(box).find("img");
              let src =
                config.resource_url +
                "img/device_icons/" +
                img.data("icon") +
                "_error.png?v=160";
              img.attr("src", src).parent().removeClass("animated");
              console.log(
                "[Start][toggle]ERROR " + device_ip + " => " + data.ERROR ||
                  "Unknown Error",
              );
            }
          });
        });
      },
    });
  });
}

function updateBox(row, data, device_status) {
  let device_protect_on = $(row).data("device_protect_on");
  let device_protect_off = $(row).data("device_protect_off");

  data = sonoff.parseStatusData(data);
  let infoBoxCounter = 1;
  let temp = getTemp(data, ", ");

  if (temp !== "") {
    $(row)
      .find(".info-" + infoBoxCounter + " span")
      .text(temp)
      .parent()
      .removeClass("hidden");
    infoBoxCounter++;
  }
  let humidity = getHumidity(data, ", ");

  if (humidity !== "") {
    $(row)
      .find(".info-" + infoBoxCounter + " span")
      .text(humidity)
      .parent()
      .removeClass("hidden");
    infoBoxCounter++;
  }
  let pressure = getPressure(data, ", ");

  if (pressure !== "") {
    $(row)
      .find(".info-" + infoBoxCounter + " span")
      .text(pressure)
      .parent()
      .removeClass("hidden");
    infoBoxCounter++;
  }

  let seapressure = getSeaPressure(data, ", ");

  if (seapressure !== "") {
    $(row)
      .find(".info-" + infoBoxCounter + " span")
      .text(seapressure)
      .parent()
      .removeClass("hidden");
    infoBoxCounter++;
  }

  let distance = getDistance(data, ", ");

  if (distance !== "") {
    $(row)
      .find(".info-" + infoBoxCounter + " span")
      .text(distance)
      .parent()
      .removeClass("hidden");
    infoBoxCounter++;
  }

  let energyPower = getEnergyPower(data);

  if (energyPower !== "") {
    $(row)
      .find(".info-" + infoBoxCounter + " span")
      .text(energyPower)
      .parent()
      .removeClass("hidden");
    infoBoxCounter++;
  }

  let gas = getGas(data, ", ");

  if (gas !== "") {
    $(row)
      .find(".info-" + infoBoxCounter + " span")
      .text(gas)
      .parent()
      .removeClass("hidden");
    infoBoxCounter++;
  }

  let idx = data.idx ? data.idx : "";

  if (idx !== "") {
    $(row).find(".idx span").text(idx);
    $("#device-list .idx").removeClass("hidden").show();
  }

  $(row).find(".version span").text(data.StatusFWR.Version);

  $(row).data("device_state", device_status.toLowerCase());

  if (device_status === "ON") {
    $(row)
      .find(".status")
      .find("input")
      .prop("checked", "checked")
      .parent()
      .removeClass("error");

    if (device_protect_off === 1) {
      $(row).addClass("disabled");
    } else {
      $(row).removeClass("disabled");
    }
  } else {
    $(row)
      .find(".status")
      .find("input")
      .removeProp("checked")
      .parent()
      .removeClass("error");

    if (device_protect_on === 1) {
      $(row).addClass("disabled");
    } else {
      $(row).removeClass("disabled");
    }
  }

  //MORE
  $(row)
    .find(".hostname span")
    .text(
      data.StatusNET.Hostname !== undefined ? data.StatusNET.Hostname : "?",
    );
  $(row)
    .find(".mac span")
    .text(data.StatusNET.Mac !== undefined ? data.StatusNET.Mac : "?");
  $(row)
    .find(".mqtt span")
    .text(data.StatusMQT !== undefined ? "1" : "0");
  $(row)
    .find(".poweronstate span")
    .text(data?.Status?.PowerOnState ?? "?");
  $(row)
    .find(".ledstate span")
    .text(data?.Status?.LedState ?? "?");
  $(row)
    .find(".savedata span")
    .text(data?.Status?.SaveData ?? "?");
  $(row)
    .find(".sleep span")
    .text(
      data.StatusPRM.Sleep !== undefined ? data.StatusPRM.Sleep + "ms" : "?",
    );
  $(row)
    .find(".bootcount span")
    .text(
      data.StatusPRM.BootCount !== undefined ? data.StatusPRM.BootCount : "?",
    );
  $(row)
    .find(".savecount span")
    .text(
      data.StatusPRM.SaveCount !== undefined ? data.StatusPRM.SaveCount : "?",
    );
  $(row)
    .find(".log span")
    .text(
      (data.StatusLOG.SerialLog !== undefined
        ? data.StatusLOG.SerialLog
        : "?") +
        "|" +
        (data.StatusLOG.WebLog !== undefined ? data.StatusLOG.WebLog : "?") +
        "|" +
        (data.StatusLOG.SysLog !== undefined ? data.StatusLOG.SysLog : "?"),
    );
  $(row)
    .find(".wificonfig span")
    .text(
      data.StatusNET.WifiConfig !== undefined ? data.StatusNET.WifiConfig : "?",
    );
  $(row)
    .find(".vcc span")
    .text(data.StatusSTS.Vcc !== undefined ? data.StatusSTS.Vcc + "V" : "?");

  $(row).removeClass("updating");
}
