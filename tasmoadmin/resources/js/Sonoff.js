import statusHelpers from "./status_helpers";

const { normalizeStatusData } = statusHelpers;

/**
 * Your classic Sonoff
 * @typedef {Object} Sonoff
 * @method streamAllStatus
 * @property {int} timeout Current state of the Sonoff
 */

class Sonoff {
  constructor(options) {
    this.options = {
      csrf_token: "",
      timeout: 10,
    };

    $.extend(this.options, options);
  }

  /**
   * streamAllStatus
   *
   * NDJSON streaming variant of getAllStatus: onResult(id, data) fires for
   * every device as soon as the server has its status instead of waiting
   * for the whole batch. The returned promise always resolves; devices
   * that never produced a result are left to the caller to handle.
   *
   * @param {int} timeout seconds before the request is aborted
   * @param {callback} onResult called with (deviceId, data) per device
   * @param {array} ids optional device ids to restrict the sweep
   */
  streamAllStatus(timeout, onResult, ids) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout * 1000);

    const body = new URLSearchParams({
      doAjaxAll: "1",
      csrf_token: this.options.csrf_token,
      cmnd: encodeURIComponent("Status 0"),
      stream: "1",
    });
    if (ids && ids.length > 0) {
      body.set("ids", ids.join(","));
    }

    const dispatch = (line) => {
      const trimmed = line.trim();
      if (trimmed === "") {
        return;
      }
      let message;
      try {
        message = JSON.parse(trimmed);
      } catch (e) {
        console.warn("[Sonoff][streamAllStatus] skipping unparseable line");
        return;
      }
      if (message && message.id !== undefined) {
        try {
          onResult(message.id, message.data);
        } catch (e) {
          console.error("[Sonoff][streamAllStatus] result handler failed", e);
        }
      }
    };

    return fetch(`${this.options.base_url}actions`, {
      method: "POST",
      body: body,
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok || !response.body) {
          return;
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const pump = () =>
          reader.read().then(({ done, value }) => {
            buffer += decoder.decode(value, { stream: !done });
            let newlineIndex;
            while ((newlineIndex = buffer.indexOf("\n")) !== -1) {
              dispatch(buffer.slice(0, newlineIndex));
              buffer = buffer.slice(newlineIndex + 1);
            }
            if (done) {
              dispatch(buffer);
              return;
            }
            return pump();
          });

        return pump();
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          console.warn("[Sonoff][streamAllStatus] request failed", error);
        }
      })
      .finally(() => clearTimeout(timer));
  }

  updateConfig(device_id, cmnd, newvalue, callback) {
    var cmnd = cmnd + " " + newvalue;

    this._doAjax(null, device_id, cmnd, callback);
  }

  generic(device_id, cmnd, newvalue, callback) {
    var newvalue = newvalue !== undefined ? " " + newvalue : "";
    var cmnd = cmnd + newvalue;

    this._doAjax(null, device_id, cmnd, callback);
  }

  /**
   * getStatus
   *
   * @param {string} ip
   * @param {int} id
   * @param {int} relais
   * @param {function} callback
   */
  toggle(ip, id, relais, callback) {
    relais = relais || 1;
    var cmnd = "Power" + relais + " toggle";

    console.log(
      "[Sonoff][toggle][" + ip + "][Relais" + relais + "] cmnd => " + cmnd,
    );

    this._doAjax(ip, id, cmnd, callback);
  }

  /**
   * getStatus
   *
   * @param {string} ip
   * @param {int} id
   * @param {int} relais
   * @param {function} callback
   */
  off(ip, id, relais, callback) {
    relais = relais || 1;
    var cmnd = "Power" + relais + " 0";

    console.log(
      "[Sonoff][toggle][" + ip + "][Relais" + relais + "] cmnd => " + cmnd,
    );

    this._doAjax(ip, id, cmnd, callback);
  }

  /**
   * _doAjax
   * @param {string} ip
   * @param {int} id
   * @param {string} cmnd
   * @param {callback} callback
   * @private
   */
  _doAjax(ip, id, cmnd, callback) {
    var ip = ip || id;
    $.ajax({
      dataType: "json",
      url: `${this.options.base_url}actions`,
      timeout: this.options.timeout * 1000,
      cache: false,
      type: "post",
      async: true,
      data: {
        doAjax: 1,
        csrf_token: this.options.csrf_token,
        id: id,
        cmnd: encodeURIComponent(cmnd),
      },
      success: function (data) {
        console.log("[Sonoff][doAjax][" + ip + "] Got response from: " + cmnd);
        if (data.WARNING) {
          alert(ip + ": " + data.WARNING);
        }
        callback(data);
      },
      error: function (data, xmlhttprequest, textstatus, message) {
        callback(data);
      },
    });
  }

  /**
   * parseDeviceStatus
   * @param {object} data
   * @param {int} device_relais
   * @returns {string}
   */
  parseDeviceStatus(data, device_relais) {
    let device_status = "NONE";
    if (data.StatusSTS !== undefined) {
      if (
        device_relais !== undefined &&
        data.StatusSTS[`POWER${device_relais}`] !== undefined
      ) {
        if (data.StatusSTS[`POWER${device_relais}`].STATE !== undefined) {
          device_status = data.StatusSTS[`POWER${device_relais}`].STATE;
        } else {
          device_status = data.StatusSTS[`POWER${device_relais}`];
        }
      } else {
        if (data.StatusSTS.POWER !== undefined) {
          if (data.StatusSTS.POWER.STATE !== undefined) {
            device_status = data.StatusSTS.POWER.STATE;
          } else {
            device_status = data.StatusSTS.POWER;
          }
        }
      }
    } else {
      if (
        device_relais !== undefined &&
        data[`POWER${device_relais}`] !== undefined
      ) {
        if (data[`POWER${device_relais}`].STATE !== undefined) {
          device_status = data[`POWER${device_relais}`].STATE;
        } else {
          device_status = data[`POWER${device_relais}`];
        }
      } else {
        if (data.POWER !== undefined) {
          if (data.POWER.STATE !== undefined) {
            device_status = data.POWER.STATE;
          } else {
            device_status = data.POWER;
          }
        }
      }
    }

    return device_status;
  }

  /**
   * parseDeviceHostname
   * @param {object} data
   * @returns {boolean|string}
   */
  parseDeviceHostname(data) {
    var device_hostname = false;

    if (data.StatusNET !== undefined) {
      if (data.StatusNET.Hostname !== undefined) {
        device_hostname = data.StatusNET.Hostname;
      }
    }
    return device_hostname;
  }

  /**
   * directAjax
   *
   * @param {string} url
   */
  directAjax(url) {
    $.ajax({
      url: url,
      timeout: this.options.timeout * 1000,
      cache: false,
      success: function (data) {},
      error: function (data, xmlhttprequest, textstatus, message) {},
    });
  }

  setDeviceValue(id, field, newvalue, td) {
    $.ajax({
      dataType: "json",
      url: `${this.options.base_url}actions`,
      timeout: this.options.timeout * 1000,
      cache: false,
      type: "post",
      data: {
        doAjax: 1,
        csrf_token: this.options.csrf_token,
        id: id,
        field: encodeURIComponent(field),
        newvalue: encodeURIComponent(newvalue),
        target: "csv",
      },
      success: function (data) {
        // var data = data || { ERROR : "NO DATA" };

        console.log(
          "[Sonoff][doAjax][" +
            id +
            "] Response from: " +
            field +
            " => " +
            JSON.stringify(data),
        );
        console.log(
          "[Sonoff][doAjax][" +
            id +
            "] Got response from: " +
            field +
            " => " +
            newvalue,
        );

        td.text(data.position);
      },
      error: function (data, xmlhttprequest, textstatus, message) {
        console.log("ERROR setDeviceValue");
      },
    });
  }

  parseStatusData(data) {
    return normalizeStatusData(data);
  }

  _parseVersion(versionString) {
    versionString = versionString.replace("-minimal", "").replace(/\./g, "");

    var last = versionString.slice(-1);
    if (isNaN(last)) {
      versionString = versionString.replace(
        last,
        last.charCodeAt(0) - 97 < 10
          ? "0" + (last.charCodeAt(0) - 97)
          : last.charCodeAt(0) - 97,
      );
    } else {
      versionString = versionString + "00";
    }

    return versionString;
  }
}

export { Sonoff };
