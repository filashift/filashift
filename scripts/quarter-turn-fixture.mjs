import {readFileSync} from "node:fs";
import {unzipSync,zipSync,strToU8} from "fflate";

// Use the bundled sample's package relationships, not its model or settings.
const template=unzipSync(readFileSync(new URL("../client/public/samples/filashift-nameplate.3mf",import.meta.url)));
export function fixture(plates, unit="millimeter"){
  const meshes=[], items=[], settings=[], plateXml=[];
  for(const [i,[w,h]] of plates.entries()){
    const id=i+1;
    const vertices=[0,0.6].flatMap(z=>[[0,0],[w,0],[w,h],[0,h]].map(([x,y])=>`<vertex x="${x}" y="${y}" z="${z}"/>`));
    const faces=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
    meshes.push(`<object id="${id}" type="model"><mesh><vertices>${vertices.join("")}</vertices><triangles>${faces.map(([a,b,c])=>`<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join("")}</triangles></mesh></object>`);
    items.push(`<item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`);
    settings.push(`<object id="${id}"><metadata key="name" value="Plate ${id} rectangle"/><metadata key="extruder" value="1"/></object>`);
    plateXml.push(`<plate><metadata key="plater_id" value="${id}"/><model_instance><metadata key="object_id" value="${id}"/><metadata key="instance_id" value="0"/></model_instance></plate>`);
  }
  return zipSync({
    "[Content_Types].xml":template["[Content_Types].xml"],"_rels/.rels":template["_rels/.rels"],
    "3D/3dmodel.model":strToU8(`<model unit="${unit}" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Application">OrcaSlicer-2.5.2</metadata><resources>${meshes.join("")}</resources><build>${items.join("")}</build></model>`),
    "Metadata/project_settings.config":strToU8(JSON.stringify({printer_settings_id:"Fixture",printable_area:["0x0","300x0","300x300","0x300"],filament_type:["PLA"],filament_colour:["#FFFFFF"],layer_height:"0.2"})),
    "Metadata/model_settings.config":strToU8(`<config>${settings.join("")}${plateXml.join("")}</config>`),
  });
}
