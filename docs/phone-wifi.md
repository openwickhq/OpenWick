# Phone on Wi-Fi

Settings → Phone on Wi-Fi (the chart page's Settings window) lets a phone on your own network look at
your OpenWick: your watchlists with prices and today's move, a symbol's price, a small three-month
chart and the "why did it move" facts for its latest day, the alerts that went off, and a portfolio
summary. No cloud and no account: the phone talks straight to your computer. It is off until you turn
it on. (This is not the phone notifications setup for alerts, which sends alerts out; this lets a phone
look in.)

## How it works

- When it's on, OpenWick starts a second, separate server on your computer's private network address
  (for example `http://192.168.1.5:3778`). The app's own server stays on `127.0.0.1` with all its
  rules as before; nothing of it is reachable through the second one.
- Settings shows the address, a one-time 8-digit pairing code and a QR code of the address with the
  code after `#` (the part of an address that the browser never sends to a server).
- The phone sends the code once and gets back a long random token (256 bits) in a cookie marked
  HttpOnly and SameSite=Strict. Only a SHA-256 hash of each token is saved, in
  `data/phone-wifi.json`, with the kind of device, its address, and when it paired and was last seen.
- Settings lists the paired phones with Revoke. Turning the feature off forgets every phone. A phone
  not seen for 90 days is forgotten too. At most 10 phones at once.
- `OW_PHONE_PORT` picks a fixed port (default 3778, or the next free one).

## Threat model

**Who can reach it.** Only devices whose address is private or link-local (10/8, 172.16/12,
192.168/16, 169.254/16, fc00::/7, fe80::/10); any other connection is closed before it's read. It
listens only on one private IPv4 address of this computer, not on every interface. Requests must name
that exact address and port in their Host header, so a website using a DNS trick to point its own
name at your computer is turned away.

**What they can see without pairing.** The phone page itself and the files it loads (OpenWick's own
open-source code and translations), and the pairing form. No data.

**What a paired phone can see.** Your watchlists, prices and today's moves for those symbols, the
latest day's move facts and saved headlines for a symbol on your watchlists, portfolio or alerts list
(nothing else can be looked up, so the phone side can't be used to make OpenWick fetch other things),
the last 50 alerts that went off, and your portfolio summary with holdings.

**What it can't do.** Change anything. Every request other than GET, apart from sending the pairing
code, is refused, and there is no route that writes your watchlists, alerts, portfolio, notes,
journal, settings, custom scripts or anything else. The app's API, the chart, the MCP endpoint and
Settings are not served on this port. Settings' own phone routes answer only on `127.0.0.1`.

**Guessing a code.** Codes are 8 random digits, last 10 minutes and work once. A device gets 5 wrong
tries per 10 minutes, and a code stops working after 10 wrong tries from anywhere.

**What isn't protected.** The connection is plain HTTP: a valid HTTPS certificate isn't possible for
a home network address without a cloud service, and a self-made one makes phone browsers warn. So
anyone who can read the network's traffic (a shared or public Wi-Fi, or a compromised router) could
read what the phone is shown and copy its token, and with it see the same read-only views until you
revoke that phone or turn the feature off. Use it only on a network you trust, such as your home
Wi-Fi. Cookies are kept per address, not per port, so other web servers on the same computer address
could receive the cookie if the phone visits them; it's only good for this read-only view. Anyone who
can use your computer can see the pairing code, as they can see everything else in OpenWick.

## Firewall

The first time it's on, the computer's firewall may ask whether OpenWick (or Node.js, when run from
source) can accept incoming connections. On Windows choose **Private networks** only, never Public.
On macOS choose Allow. On Linux with a firewall such as ufw, allow the port from your local network
only, for example `sudo ufw allow from 192.168.1.0/24 to any port 3778 proto tcp`. If the phone can't
open the address, the firewall is the usual reason; some routers also keep Wi-Fi devices apart
("client isolation" or "guest network").
