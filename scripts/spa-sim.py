#!/usr/bin/env python3
"""Simulateur du module spa (firmware 4.1.0) pour développer la carte spa-carte dans ha-test.

Publie par MQTT, sur le broker interne du conteneur (127.0.0.1:1883), les mêmes entités Home Assistant
que le vrai module (mêmes object_id : sensor.spa_temperature, select.spa_mode…), et répond aux mêmes
commandes, y compris les commandes JSON de la carte sur aha/<id>/spa_cmd.

Comportement simplifié d'un Balboa GL8000 :
- chauffe ~1,3 °C/h en Standard (et en Économie ou Veille seulement pendant la filtration), refroidit ~0,4 °C/h ;
- en Économie et en Veille hors filtration, le spa affiche ---- (température non lue) ;
- filtration F1 23:00–04:00 (heure de Paris), ozonateur pendant la filtration ;
- bain programmé, J'ai fini, consigne hors-gel, comme le module.
SIM_SPEED (variable d'environnement) accélère le temps de l'eau (1 = réel).

Aucune dépendance : petit client MQTT 3.1.1 intégré.
"""
import json
import os
import socket
import struct
import sys
import time
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

HOST, PORT = "127.0.0.1", 1883
DEV = "spa_simulateur"                 # identifiant d'appareil (le vrai module utilise son adresse MAC)
PFX = f"aha/{DEV}"
CMD_TOPIC = f"{PFX}/spa_cmd"
AVTY = f"{PFX}/avty_t"
SPEED = float(os.environ.get("SIM_SPEED", "1"))
TZ = ZoneInfo("Europe/Paris")
FW = "4.1.1-sim"


def log(*a):
    print("[spa-sim]", *a, flush=True)


# ---------------------------------------------------------------- client MQTT minimal
class Mqtt:
    def __init__(self):
        self.s = None
        self.buf = b""
        self.pid = 1

    @staticmethod
    def _len(n):
        out = bytearray()
        while True:
            b = n % 128
            n //= 128
            out.append(b | (0x80 if n else 0))
            if not n:
                return bytes(out)

    @staticmethod
    def _str(s):
        b = s.encode()
        return struct.pack("!H", len(b)) + b

    def _send(self, head, body):
        self.s.sendall(bytes([head]) + self._len(len(body)) + body)

    def connect(self):
        self.s = socket.create_connection((HOST, PORT), timeout=10)
        will = self._str(AVTY) + self._str("offline")
        flags = 0x02 | 0x04 | 0x20          # clean session, will, will retain
        body = self._str("MQTT") + bytes([4, flags]) + struct.pack("!H", 30) + self._str(DEV) + will
        self._send(0x10, body)
        self.s.settimeout(0.2)

    def publish(self, topic, payload, retain=False):
        if isinstance(payload, (dict, list)):
            payload = json.dumps(payload, ensure_ascii=False)
        self._send(0x30 | (1 if retain else 0), self._str(topic) + str(payload).encode())

    def subscribe(self, topic):
        self.pid += 1
        self._send(0x82, struct.pack("!H", self.pid) + self._str(topic) + b"\x00")

    def ping(self):
        self._send(0xC0, b"")

    def poll(self):
        """Messages reçus : liste de (sujet, texte)."""
        try:
            data = self.s.recv(4096)
            if data == b"":
                raise ConnectionError("broker fermé")
            self.buf += data
        except socket.timeout:
            pass
        out = []
        while len(self.buf) >= 2:
            mul, n, i = 1, 0, 1
            while True:
                if i >= len(self.buf):
                    return out
                b = self.buf[i]
                n += (b & 0x7F) * mul
                mul *= 128
                i += 1
                if not b & 0x80:
                    break
            if len(self.buf) < i + n:
                return out
            head, body = self.buf[0], self.buf[i:i + n]
            self.buf = self.buf[i + n:]
            if head >> 4 == 3:
                tl = struct.unpack("!H", body[:2])[0]
                topic = body[2:2 + tl].decode()
                rest = body[2 + tl:]
                if (head >> 1) & 3:
                    rest = rest[2:]
                out.append((topic, rest.decode(errors="replace")))
        return out


# ---------------------------------------------------------------- entités (comme sensor.cpp setupHomeAssistant)
DEVICE = {"ids": DEV, "name": "Spa (simulateur)", "sw": FW, "mf": "Balboa", "mdl": "GL8000 · ML700"}
OPT_MODE = ["Standard", "Économie", "Veille"]
OPT_PUMP = ["Arrêt", "Marche"]

ENTITIES = [
    # (composant, id, object_id, nom, extra)
    ("sensor", "temp", "spa_temperature", "Température de l'eau",
     {"dev_cla": "temperature", "stat_cla": "measurement", "unit_of_meas": "°C"}),
    ("sensor", "targetTemp", "spa_consigne", "Consigne",
     {"dev_cla": "temperature", "stat_cla": "measurement", "unit_of_meas": "°C"}),
    ("sensor", "timeToTemp", "spa_temps_de_chauffe", "Temps de chauffe restant",
     {"dev_cla": "duration", "unit_of_meas": "min", "ic": "mdi:clock"}),
    ("sensor", "tubpower", "spa_puissance", "Puissance estimée",
     {"dev_cla": "power", "stat_cla": "measurement", "unit_of_meas": "kW"}),
    ("sensor", "status", "spa_etat", "État", {"ic": "mdi:hot-tub", "attr": True}),
    ("sensor", "display", "spa_affichage", "Message du spa", {"ic": "mdi:message-alert-outline"}),
    ("sensor", "lastRead", "spa_derniere_mesure", "Dernière mesure", {"dev_cla": "timestamp"}),
    ("sensor", "bath", "spa_bain", "Bain programmé", {"ic": "mdi:calendar-clock", "attr": True}),
    ("sensor", "filtCycles", "spa_cycles_filtration", "Cycles de filtration", {"ic": "mdi:filter-outline", "attr": True}),
    ("sensor", "module", "spa_module", "Module", {"ic": "mdi:chip", "attr": True}),
    ("sensor", "lastCommand", "spa_derniere_commande", "Dernière commande", {"ic": "mdi:console", "attr": True}),
    ("binary_sensor", "heater", "spa_chauffe", "Chauffe", {"dev_cla": "heat"}),
    ("binary_sensor", "filtration", "spa_filtration", "Filtration", {"dev_cla": "running"}),
    ("binary_sensor", "ozone", "spa_ozone", "Ozonateur", {"dev_cla": "running"}),
    ("binary_sensor", "tempRead", "spa_temperature_lue", "Température affichée", {"ic": "mdi:thermometer-check"}),
    ("binary_sensor", "busy", "spa_commande_en_cours", "Commande en cours", {"ic": "mdi:timer-sand"}),
    ("select", "mode", "spa_mode", "Mode", {"ops": OPT_MODE, "ic": "mdi:tune-variant", "cmd": True}),
    ("select", "pump1", "spa_pompe_1", "Pompe 1", {"ops": OPT_PUMP, "ic": "mdi:chart-bubble", "cmd": True}),
    ("select", "pump2", "spa_pompe_2", "Pompe 2", {"ops": OPT_PUMP, "ic": "mdi:chart-bubble", "cmd": True}),
    ("select", "aux", "spa_blower", "Blower", {"ops": OPT_PUMP, "ic": "mdi:weather-windy", "cmd": True}),
    ("switch", "light", "spa_eclairage", "Éclairage", {"ic": "mdi:lightbulb", "cmd": True}),
    ("number", "sleepT", "spa_consigne_hors_gel", "Consigne hors-gel (veille)",
     {"unit_of_meas": "°C", "min": 26, "max": 40, "step": 0.5, "mode": "box", "ic": "mdi:snowflake-thermometer", "cmd": True}),
    ("button", "finish", "spa_j_ai_fini", "J'ai fini", {"ic": "mdi:weather-night", "cmd": True, "nostate": True}),
    ("button", "flip", "spa_inverser_affichage", "Inverser l'affichage du spa", {"ic": "mdi:swap-vertical", "cmd": True, "nostate": True}),
    ("button", "bathCancel", "spa_annuler_bain", "Annuler le bain", {"ic": "mdi:calendar-remove", "cmd": True, "nostate": True}),
]


def discovery(m):
    for comp, uid, obj, name, ex in ENTITIES:
        cfg = {"name": name, "uniq_id": f"{DEV}_{uid}", "obj_id": obj, "default_entity_id": f"{comp}.{obj}", "dev": DEVICE, "avty_t": AVTY}
        if not ex.get("nostate"):
            cfg["stat_t"] = f"{PFX}/{uid}/stat_t"
        if ex.get("cmd"):
            cfg["cmd_t"] = f"{PFX}/{uid}/cmd_t"
        if ex.get("attr"):
            cfg["json_attr_t"] = f"{PFX}/{uid}/attr_t"
        for k in ("dev_cla", "stat_cla", "unit_of_meas", "ic", "ops", "min", "max", "step", "mode"):
            if k in ex:
                cfg[k] = ex[k]
        m.publish(f"homeassistant/{comp}/{DEV}/{uid}/config", cfg, retain=True)
    m.publish(f"homeassistant/climate/{DEV}/temp/config", {
        "name": "Spa", "uniq_id": f"{DEV}_temp", "obj_id": "spa_thermostat", "default_entity_id": "climate.spa_thermostat", "dev": DEVICE, "avty_t": AVTY,
        "curr_temp_t": f"{PFX}/hvac/curr_temp_t", "temp_cmd_t": f"{PFX}/hvac/temp_cmd_t",
        "temp_stat_t": f"{PFX}/hvac/temp_stat_t", "mode_stat_t": f"{PFX}/hvac/mode_stat_t",
        "modes": ["auto", "heat", "off"], "min_temp": 26, "max_temp": 40, "temp_step": 0.5, "temp_unit": "C"}, retain=True)


# ---------------------------------------------------------------- spa simulé
class Spa:
    def __init__(self):
        self.water = 31.0
        self.target = 37.0
        self.mode = 1                 # 0 Standard, 1 Économie, 2 Veille
        self.p1 = self.p2 = self.aux = 0
        self.light = False
        self.sleep_t = 26.0
        self.bath = None              # dict start, at, back, goal, phase
        self.busy_until = 0
        self.fin_steps = []           # (t, action) de J'ai fini / bain
        self.last_read = time.time()
        self.result = None
        self.heat_rate, self.cool_rate = 1.3, 0.4

    def filtering(self, now):
        h = datetime.fromtimestamp(now, TZ).hour
        return h >= 23 or h < 4

    def heating(self, now):
        if self.water >= self.target - 0.3:
            return False
        return self.mode == 0 or self.filtering(now)

    def temp_read(self, now):
        return self.mode == 0 or self.filtering(now) or self.busy_until > now

    def step(self, dt, now):
        h = dt / 3600 * SPEED
        if self.heating(now):
            self.water = min(self.target, self.water + self.heat_rate * h)
        else:
            self.water = max(12.0, self.water - self.cool_rate * h)
        if self.temp_read(now):
            self.last_read = now
        # séquences en cours (J'ai fini, bain)
        while self.fin_steps and self.fin_steps[0][0] <= now:
            _, act = self.fin_steps.pop(0)
            act()
        b = self.bath
        if b:
            if now >= b["back"]:
                self.seq([lambda: setattr(self, "mode", 2), lambda: setattr(self, "target", self.sleep_t)])
                log("bain terminé, remise en veille")
                self.bath = None
            elif b["phase"] == 0 and now >= b["start"]:
                b["phase"] = 1
                self.seq([lambda: setattr(self, "mode", 0), lambda: setattr(self, "target", b["goal"])])
                log("bain : mise en route")

    def seq(self, acts, gap=2.0):
        now = time.time()
        t = max([now] + [s[0] for s in self.fin_steps])
        for a in acts:
            t += gap
            self.fin_steps.append((t, a))
        self.busy_until = max(self.busy_until, t + 0.5)

    def done(self, cmd, why="", detail=""):
        self.result = {"cmd": cmd, "ok": not why, "msg": why or "ok", "detail": detail,
                       "at": iso(time.time())}

    def bath_start_for(self, at, goal):
        now = time.time()
        start = at
        for _ in range(8):
            ts = self.water - self.cool_rate * max(0, start - now) / 3600
            start = at - max(0, goal - ts) / self.heat_rate * 3600 - 1800
        return now if start <= now else int(start // 900 * 900)

    def plan_bath(self, j):
        now = time.time()
        at, goal = int(j.get("at") or 0), round(float(j.get("goal") or 0) * 2) / 2
        back = int(j.get("back") or 0) or at + 48 * 3600
        start = int(j.get("start") or 0) or self.bath_start_for(at, goal)
        if not (start < at < back and at > now and back - at <= 72 * 3600 and 26 <= goal <= 40):
            return self.done("bath", "bad values")
        self.bath = {"start": max(start, int(now)), "at": at, "back": back, "goal": goal, "phase": 0}
        log("bain programmé", self.bath)
        self.done("bath")

    def cancel_bath(self):
        if not self.bath:
            return self.done("bath_cancel", "", "none")
        if self.bath["phase"] == 0:
            self.bath = None
            return self.done("bath_cancel", "", "cancelled")
        self.bath["back"] = time.time()
        self.done("bath_cancel", "", "sleep")

    def finish(self):
        if self.busy_until > time.time():
            return self.done("finish", "busy")
        stop = []
        if self.p1 and not self.filtering(time.time()):
            stop.append("pompe 1")
        if self.p2:
            stop.append("pompe 2")
        if self.aux:
            stop.append("blower")
        if self.light:
            stop.append("lumière")
        self.bath = None
        acts = []
        if "pompe 1" in stop:
            acts.append(lambda: setattr(self, "p1", 0))
        if self.p2:
            acts.append(lambda: setattr(self, "p2", 0))
        if self.aux:
            acts.append(lambda: setattr(self, "aux", 0))
        if self.light:
            acts.append(lambda: setattr(self, "light", False))
        acts += [lambda: setattr(self, "mode", 2), lambda: setattr(self, "target", self.sleep_t)]
        self.seq(acts)
        self.done("finish", "", ", ".join(stop))


def iso(t):
    return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%dT%H:%M:%S+00:00") if t else ""


STATE_FR = ["Standard", "Économie", "Veille"]
STATE_CODE = ["Standard", "Economy", "Sleep"]


def states(spa, now):
    filt = spa.filtering(now)
    read = spa.temp_read(now)
    heat = spa.heating(now)
    b = spa.bath
    if not b:
        bst = "aucun"
    elif b["phase"] == 0:
        bst = "prévu"
    elif now < b["at"]:
        bst = "en chauffe"
    else:
        bst = "prêt"
    ttt = int(max(0, spa.target - spa.water) / spa.heat_rate * 60 / SPEED) if heat else 0
    power = (2.8 if heat else 0) + (0.31 if filt else 0) + (1.3 if spa.p1 else 0) + (0.6 if spa.p2 else 0)
    s = {
        "temp": f"{spa.water:.1f}" if read else None,
        "targetTemp": f"{spa.target:.1f}",
        "timeToTemp": str(ttt),
        "tubpower": f"{power:.1f}",
        "status": STATE_FR[spa.mode],
        "display": "-",
        "lastRead": iso(spa.last_read),
        "bath": bst,
        "filtCycles": "23:00–04:00 · 23:05–23:10",
        "module": FW,
        "lastCommand": f"{spa.result['cmd']} : {spa.result['msg']}" if spa.result else "-",
        "heater": "ON" if heat else "OFF",
        "filtration": "ON" if filt else "OFF",
        "ozone": "ON" if filt else "OFF",
        "tempRead": "ON" if read else "OFF",
        "busy": "ON" if spa.busy_until > now else "OFF",
        "mode": OPT_MODE[spa.mode],
        "pump1": OPT_PUMP[1 if spa.p1 else 0],
        "pump2": OPT_PUMP[1 if spa.p2 else 0],
        "aux": OPT_PUMP[1 if spa.aux else 0],
        "light": "ON" if spa.light else "OFF",
        "sleepT": f"{spa.sleep_t:.1f}",
    }
    attrs = {
        "status": {"code": STATE_CODE[spa.mode], "standby": False},
        "bath": {"start": iso(b["start"]) if b else "", "ready": iso(b["at"]) if b else "", "back": iso(b["back"]) if b else "",
                 "start_ts": b["start"] if b else 0, "ready_ts": b["at"] if b else 0, "back_ts": b["back"] if b else 0,
                 "goal": b["goal"] if b else 0, "heat_rate": spa.heat_rate, "cool_rate": spa.cool_rate,
                 "heat_runs": 4, "cool_runs": 3, "last_temp": round(spa.water, 1), "sleep_t": spa.sleep_t,
                 "cmd_topic": CMD_TOPIC},
        "filtCycles": {"f1_start": "23:00", "f1_end": "04:00", "f2_start": "23:05", "f2_end": "23:10",
                       "read_at": iso(now - 3600), "spa_clock": datetime.fromtimestamp(now, TZ).strftime("%H:%M"),
                       "spa_clock_at": iso(now - 600), "spa_clock_diff": 0},
        "module": {"variant": "simulateur", "ip": "127.0.0.1", "rssi": -58, "uptime_h": round((now - START) / 3600, 1),
                   "heap_kb": 160, "heap_min_kb": 141, "boots": 1, "boot_reason": "simulateur", "panel": True,
                   "pulses": 12, "ota": "", "ota_pct": -1},
        "lastCommand": spa.result or {},
    }
    hv = {"curr_temp_t": f"{spa.water:.1f}" if read else None, "temp_stat_t": f"{spa.target:.1f}",
          "mode_stat_t": "heat" if heat else ("auto" if spa.mode == 0 else "off")}
    return s, attrs, hv


def handle(spa, topic, payload):
    now = time.time()
    if topic == CMD_TOPIC:
        try:
            j = json.loads(payload)
        except ValueError:
            return
        c = j.get("cmd")
        log("commande carte", j)
        if c == "bath":
            spa.plan_bath(j)
        elif c == "bath_cancel":
            spa.cancel_bath()
        elif c == "finish":
            spa.finish()
        elif c == "flip":
            spa.done("flip")
        elif c == "ota":
            spa.done("ota", "simulateur", j.get("ver", ""))
        return
    uid = topic[len(PFX) + 1:].split("/")[0]
    log("commande", uid, payload)
    if uid == "mode" and payload in OPT_MODE:
        m = OPT_MODE.index(payload)
        spa.seq([lambda: setattr(spa, "mode", m)], gap=3)
        spa.done("mode")
    elif uid in ("pump1", "pump2", "aux") and payload in OPT_PUMP:
        v = OPT_PUMP.index(payload)
        spa.seq([lambda: setattr(spa, {"pump1": "p1", "pump2": "p2", "aux": "aux"}[uid], v)], gap=1)
        spa.done("key", "", uid)
    elif uid == "light":
        spa.seq([lambda: setattr(spa, "light", payload == "ON")], gap=1)
        spa.done("key", "", "éclairage")
    elif uid == "sleepT":
        spa.sleep_t = max(26, min(40, round(float(payload) * 2) / 2))
        spa.done("sleep_t")
    elif uid == "hvac":
        t = max(26, min(40, round(float(payload) * 2) / 2))
        spa.seq([lambda: setattr(spa, "target", t)], gap=2)
        spa.done("target")
    elif uid == "finish":
        spa.finish()
    elif uid == "flip":
        spa.done("flip")
    elif uid == "bathCancel":
        spa.cancel_bath()


START = time.time()


def run():
    spa = Spa()
    while True:
        try:
            m = Mqtt()
            m.connect()
            log("connecté au broker")
            discovery(m)
            m.publish(AVTY, "online", retain=True)
            m.subscribe(f"{PFX}/+/cmd_t")
            m.subscribe(f"{PFX}/hvac/temp_cmd_t")
            m.subscribe(CMD_TOPIC)
            m.subscribe("homeassistant/status")
            sent, last, ping = {}, time.time(), time.time()
            while True:
                for topic, payload in m.poll():
                    if topic == "homeassistant/status" and payload == "online":
                        discovery(m)          # HA a redémarré : il relit la découverte
                        sent = {}
                        continue
                    handle(spa, topic, payload)
                now = time.time()
                spa.step(now - last, now)
                last = now
                s, attrs, hv = states(spa, now)
                for uid, v in s.items():
                    if v is not None and sent.get(uid) != v:
                        m.publish(f"{PFX}/{uid}/stat_t", v, retain=True)
                        sent[uid] = v
                for uid, a in attrs.items():
                    k = "attr:" + uid
                    txt = json.dumps(a, ensure_ascii=False, sort_keys=True)
                    if sent.get(k) != txt:
                        m.publish(f"{PFX}/{uid}/attr_t", txt, retain=True)
                        sent[k] = txt
                for t, v in hv.items():
                    k = "hvac:" + t
                    if v is not None and sent.get(k) != v:
                        m.publish(f"{PFX}/hvac/{t}", v, retain=True)
                        sent[k] = v
                if now - ping > 15:
                    m.ping()
                    ping = now
        except (OSError, ConnectionError) as e:
            log("broker indisponible :", e, "- nouvel essai dans 5 s")
            time.sleep(5)


if __name__ == "__main__":
    try:
        run()
    except KeyboardInterrupt:
        sys.exit(0)
