import fs from "node:fs";

function replaceOnce(source, from, to) {
  const matches = source.split(from).length - 1;
  if (matches !== 1) {
    throw new Error("gamepad anchor matched " + matches + " times: " + from);
  }
  return source.replace(from, () => to);
}

// Input adapters feed the existing action functions and stay out of transport
// and server rules. Validate every join point against the vendored bundle.
export function patchGamepadClient(source) {
  const bridge = fs.readFileSync(
    new URL("./client-gamepad-bridge.js", import.meta.url),
    "utf8"
  );
  let out =
    'import { createGamepadInput, padProfile, padNames, bindPad } from "./jagunco-gamepad.mjs";\n' +
    source;
  const movement = "function Ru(){let e=0,t=0,n;if(ko){if(!Gr)return;n=Mu}";
  const nativeAngle =
    "if((e!=0||t!=0)&&(n=Math.atan2(t,e)),n!==void 0)return u.fixTo(n,2)";
  const nativeAim =
    "function ui(){return y?(!y.lockDir&&!ko&&(_s=Math.atan2(Wf-Pt/2,bf-Rt/2)),u.fixTo(_s||0,2)):0}";
  const nativeAttack =
    'function tn(){y&&y.alive&&(Pe&&!Ur&&Fi.push(Date.now()),Ur=!!Pe,H.send("F",Pe,ui()),Pe&&(Gs=null))}';
  const nativeMoveSend =
    'function la(){const e=Ru();(Dc==null||e==null||Math.abs(e-Dc)>.3)&&(H.send("9",e),Dc=e)}';
  // Share the native options handlers. The pointer path retains its trusted-event wrapper.
  const options = [
    ["is", 'Ze.setCombined(is.checked),sa(),nt.style.display=="block"&&yi()'],
    [
      "t",
      'Rs[e[0]]=t.checked,Je(e[2],t.checked?"1":"0"),t.checked||Array.prototype.slice.call(Di.querySelectorAll(".chatToast."+e[0])).forEach(function(n){n.remove()})',
    ],

    ["hr", "_c(i.target.checked)"],
    ["Ec", 'Fn=Ec.checked,ta.hidden=!Fn||!Z,Je("show_ping",Fn?"true":"false")'],
    ["Cc", 'qn=Cc.checked,oo.hidden=!qn||!Z,Je("show_fps",qn?"true":"false")'],
    ["Tc", 'Hn=Tc.checked,ni.hidden=!Hn||!Z,Je("show_cps",Hn?"true":"false")'],
    ["n", '_o=n.checked,Je("show_grid",_o?"true":"false")'],
    ["o", 'Li=o.checked,Je("camera_lock",Li?"true":"false")'],
  ];
  const patches = [
    [
      's.onclick=u.checkTrusted(function(){H.send("H",a)}),u.hookTouchEvents(s)',
      's.onclick=u.checkTrusted(jaguncoPadUi.upgrades.register(s,N.weapons[a]||N.list[a-N.weapons.length],function(){H.send("H",a)})),u.hookTouchEvents(s)',
    ],
    [
      "function Nu(e,t){y&&(Kg(e,t),Du())}",
      "function Nu(e,t){y&&(Kg(e,t),jaguncoPadUi.upgrades.refresh(),Du())}",
    ],
    ...options.map(([node, body]) => {
      const fn =
        "function(" +
        (["n", "o", "is", "t"].includes(node) ? "" : "i") +
        "){" +
        body +
        "}";
      return [
        node + ".onchange=u.checkTrusted(" + fn + ")",
        node +
          ".onchange=u.checkTrusted(jaguncoPadOption(" +
          node +
          "," +
          fn +
          "))",
      ];
    }),
    [
      "u.hookTouchEvents(h,!0),l&&bg(h,s.id,c)",
      "jaguncoStoreRows.set(h,{item:s,tail:c,owned:!!l}),u.hookTouchEvents(h,!0),l&&bg(h,s.id,c)",
    ],
    [
      "function yi(){if(y){u.removeAllChildren(Aa);",
      "function yi(){if(y){jaguncoStoreVersion++;u.removeAllChildren(Aa);",
    ],
    [
      movement,
      fs.readFileSync(
        new URL("./client-gamepad-ui.js", import.meta.url),
        "utf8"
      ) +
        "\n" +
        bridge +
        "\n" +
        movement.replace(
          "if(!Gr)return;n=Mu",
          "if(Gr)n=Mu;else if(jaguncoPad.move!==null)n=jaguncoPad.move;else return"
        ),
    ],
    [
      nativeAngle,
      "if(e!=0||t!=0)n=Math.atan2(t,e);if(n===void 0&&jaguncoPad.move!==null)n=jaguncoPad.move;if(n!==void 0)return u.fixTo(n,2)",
    ],
    [
      nativeAim,
      "function ui(){if(!y)return 0;if(!y.lockDir){if(jaguncoPad.aim!==null)_s=jaguncoPad.aim;else if(!ko)_s=Math.atan2(Wf-Pt/2,bf-Rt/2)}return u.fixTo(_s||0,2)}",
    ],
    [
      nativeAttack,
      `function tn(){
    if (!y || !y.alive) return;
    const pad = jaguncoPad.attacking;
    const down = !!Pe || pad;
    const shared = pad || jaguncoPadUsedAttack;
    jaguncoPadUsedAttack = pad;
    if (shared && down === jaguncoAttackSent) { Ur = down; return; }
    jaguncoAttackSent = down;
    if (down && !Ur) Fi.push(Date.now());
    Ur = down;
    H.send("F", down ? 1 : 0, ui());
    if (down) Gs = null;
}`,
    ],
    [
      nativeMoveSend,
      `function la(){
    const e=Ru();
    const delta=e==null||Dc==null?0:e-Dc;
    if ((jaguncoPadMovementUpdate ? (Dc==null)!==(e==null) : Dc==null||e==null) ||
        (jaguncoPadMovementUpdate ? Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta))) : Math.abs(delta))>.3) {
        if (jaguncoPadMovementUpdate && !jaguncoAllowPadMove(e==null)) return;
        H.send("9",e);
        Dc=e;
    }
}`,
    ],
    [
      "bf=i.clientX,Wf=i.clientY",
      "bf=i.clientX,Wf=i.clientY,jaguncoPad.yieldAim()",
    ],
    ["function Fu(){Yn", "function Fu(){jaguncoSamplePad();Yn"],
    ["function Fg(e){rt", "function Fg(e){jaguncoResetPadSession();rt"],
    ["function Hg(){Z", "function Hg(){jaguncoResetPadSession();Z"],
    ["function Mc(e){", "function Mc(e){jaguncoResetPadSession();"],
    [
      "onRotateMoving:(t,n)=>{n.force<.25||(",
      "onRotateMoving:(t,n)=>{n.force<.25||(jaguncoPad.yieldAim(),",
    ],
    [
      "onRotateAttacking:(t,n)=>{n.force<.25||(",
      "onRotateAttacking:(t,n)=>{n.force<.25||(jaguncoPad.yieldAim(),",
    ],
    ["if(t){if(Pe)return;", "if(t){if(Pe||jaguncoPad.attacking)return;"],
    [
      'setTimeout(function(){Pe||H.send("F",0,null)},150)',
      'setTimeout(function(){Pe||jaguncoPad.attacking||H.send("F",0,null)},150)',
    ],
    [
      '}else a&&Rn(e),H.send("F",1,ui()),H.send("F",0,null),Gs=null}',
      '}else if(!jaguncoPad.attacking)a&&Rn(e),H.send("F",1,ui()),H.send("F",0,null),Gs=null}',
    ],
  ];
  for (const [from, to] of patches) out = replaceOnce(out, from, to);
  return out;
}
