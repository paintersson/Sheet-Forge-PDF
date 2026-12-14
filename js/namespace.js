/* Shared namespace & lightweight Pub/Sub bus (no bundler / no ES-module CORS issues on file://) */
(function (global) {
  'use strict';

  var listeners = {};

  global.SheetForge = {
    on: function (event, fn) {
      if (!listeners[event]) listeners[event] = [];
      listeners[event].push(fn);
    },
    off: function (event, fn) {
      if (!listeners[event]) return;
      listeners[event] = listeners[event].filter(function (f) { return f !== fn; });
    },
    emit: function (event, payload) {
      var list = listeners[event];
      if (!list) return;
      for (var i = 0; i < list.length; i++) {
        list[i](payload);
      }
    }
  };
})(window);
