"""Combine the two synthetic cubes from make_prusa_fixture.py (after A1 conversion)
into one two-part 20+20 mm tower. Usage: python3 make-pause-control.py input output"""
import re, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as src, zipfile.ZipFile(sys.argv[2], "w", zipfile.ZIP_DEFLATED) as dst:
    for name in src.namelist():
        if name=="Metadata/custom_gcode_per_layer.xml": continue
        data=src.read(name)
        if name=="3D/3dmodel.model":
            s=data.decode()
            refs=re.findall(r"<component\b[^>]+/>",s)
            assert len(refs)==2
            top=refs[1].replace('1 0 0 0 1 0 0 0 1 0 0 0','1 0 0 0 1 0 0 0 1 -35 0 20')
            s=re.sub(r'<object id="4"[^>]*>.*?</object>', '', s, flags=re.S)
            s=s.replace(refs[0],refs[0]+'\n'+top)
            data=re.sub(r'<item objectid="4"[^>]*/>', '',s).encode()
        if name=="Metadata/model_settings.config":
            s=data.decode()
            part=re.search(r'<part id="3".*?</part>',s,re.S)[0].replace('</part>','<metadata key="extruder" value="2"/></part>')
            s=re.sub(r'<object id="4">.*?</object>', '',s,flags=re.S).replace('</object>',part+'</object>',1)
            s=re.sub(r'<model_instance>\s*<metadata key="object_id" value="4"/>.*?</model_instance>','',s,flags=re.S)
            data=s.encode()
        dst.writestr(name,data)
