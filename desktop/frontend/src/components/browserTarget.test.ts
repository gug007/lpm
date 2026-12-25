import { describe, expect, it } from "vitest";
import { toTarget } from "./browserTarget";

const google = (text: string) => `https://www.google.com/search?q=${encodeURIComponent(text)}`;

describe("what an address typed into a Browser tab opens", () => {
  it.each([
    ["192.168.1.20", "http://192.168.1.20"],
    ["192.168.1.20:3000", "http://192.168.1.20:3000"],
    ["192.168.1.20:3000/orders?page=2#top", "http://192.168.1.20:3000/orders?page=2#top"],
    ["10.0.0.7?debug=1", "http://10.0.0.7?debug=1"],
    ["127.0.0.1", "http://127.0.0.1"],
    ["0.0.0.0:8080", "http://0.0.0.0:8080"],
    ["  172.16.0.4:80  ", "http://172.16.0.4:80"],
    ["8.8.8.8", "http://8.8.8.8"],
  ])("goes to the IPv4 address %s", (typed, url) => expect(toTarget(typed)).toBe(url));

  it.each([
    ["[::1]", "http://[::1]"],
    ["[::1]:3000", "http://[::1]:3000"],
    ["[fe80::1c2a]:3000/a", "http://[fe80::1c2a]:3000/a"],
    ["[2001:DB8::1]", "http://[2001:DB8::1]"],
    ["[::ffff:192.168.1.20]:3000", "http://[::ffff:192.168.1.20]:3000"],
  ])("goes to the IPv6 address %s", (typed, url) => expect(toTarget(typed)).toBe(url));

  it.each([
    ["localhost", "http://localhost"],
    ["localhost:3000", "http://localhost:3000"],
    ["localhost/admin", "http://localhost/admin"],
    ["localhost:3000?tab=1", "http://localhost:3000?tab=1"],
    ["Localhost:3000", "http://Localhost:3000"],
    ["acme.localhost", "http://acme.localhost"],
    ["acme.localhost:3000", "http://acme.localhost:3000"],
    ["eu.acme.localhost:3000/signin", "http://eu.acme.localhost:3000/signin"],
    ["my-shop.LOCALHOST:3000", "http://my-shop.LOCALHOST:3000"],
  ])("goes to the local name %s", (typed, url) => expect(toTarget(typed)).toBe(url));

  it.each([
    [":3000", "http://localhost:3000"],
    [":3000/orders", "http://localhost:3000/orders"],
    [":8080?x=1", "http://localhost:8080?x=1"],
  ])("takes a port alone, %s, for one of this project's", (typed, url) => expect(toTarget(typed)).toBe(url));

  it.each([
    ["https://192.168.1.20", "https://192.168.1.20"],
    ["https://acme.localhost:3000", "https://acme.localhost:3000"],
    ["file:///tmp/index.html", "file:///tmp/index.html"],
    ["about:blank", "about:blank"],
    ["github.com", "https://github.com"],
    ["github.com:8443/x", "https://github.com:8443/x"],
    ["localhost.com", "https://localhost.com"],
    ["acme.localhost.dev", "https://acme.localhost.dev"],
    ["", ""],
    ["   ", ""],
  ])("reads %s as before", (typed, url) => expect(toTarget(typed)).toBe(url));

  it.each([
    "react 19.2.0.1 release",
    "192.168.1.20 not answering",
    "300.1.1.1",
    "1.2.3",
    "1.2.3.4.5",
    "19.2.0",
    ":)",
    ":3000 in use",
    ":300000",
    "[1:2]",
    "[]:3000",
    "[array]",
    "localhost refused to connect",
    "acme.localhost not working",
    "what is .localhost",
    "mylocalhost",
  ])("still searches for “%s”", (typed) => expect(toTarget(typed)).toBe(google(typed)));
});
