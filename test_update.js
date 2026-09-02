require('dotenv').config({ path: '.env.local' });
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function testUpdate() {
  console.log("Fetching projects...");
  const { data: projects, error: fetchError } = await supabase.from('projects').select('*');
  if (fetchError) {
    console.error("Fetch Error:", fetchError);
    return;
  }
  
  if (!projects || projects.length === 0) {
    console.log("No projects found.");
    return;
  }
  
  const project = projects[0];
  console.log("Updating project:", project.id, project.title);
  
  const { data, error } = await supabase.from('projects').update({ title: project.title + ' (updated)' }).eq('id', project.id).select();
  if (error) {
    console.error("Update Error:", error);
  } else if (!data || data.length === 0) {
    console.error("0 rows updated. RLS issue?");
  } else {
    console.log("Update Success:", data);
  }
}

testUpdate();
