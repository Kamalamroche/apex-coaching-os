import { Gate } from "../app/Gate";
import { mount } from "../mount";
import { enableOffline } from "../offline";
import { ClientApp } from "./ClientApp";
import { ClientLive } from "./ClientLive";

mount(<Gate side="client" demo={() => <ClientApp />} live={(l) => <ClientLive {...l} />} />);
enableOffline();
import "../siteLook";
